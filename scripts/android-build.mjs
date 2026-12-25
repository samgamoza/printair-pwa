// Builds the Android app that goes on Google Play. Run it with "Build Android App.bat".
//
// The Android app is a thin wrapper (a Trusted Web Activity) that opens the live PrintAir site full
// screen, so the app itself only needs rebuilding when something in android/twa-manifest.json
// changes: the name, the icon, the address, the version. Day-to-day changes to PrintAir reach
// people the moment the website is deployed, with no new upload.
//
//   node scripts/android-build.mjs                       build and sign the app
//   node scripts/android-build.mjs fingerprint AA:BB:…   add Google Play's own signing fingerprint
//
// The signing key's password is typed by the person running this and is never written anywhere.
// For an unattended run, set BUBBLEWRAP_KEYSTORE_PASSWORD and answer the version question with
// --new-version or --same-version.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const BUBBLEWRAP = '@bubblewrap/cli@1.28.1';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const androidDir = path.join(root, 'android');
const manifestPath = path.join(androidDir, 'twa-manifest.json');
const assetLinksPath = path.join(root, 'public', '.well-known', 'assetlinks.json');
const win = process.platform === 'win32';

const say = (text = '') => console.log(text);
function stop(text) {
  console.error(`\n${text}\n`);
  process.exit(1);
}

/** Adds a signing fingerprint to the file that tells Android this app may open the site full screen. */
function addFingerprint(fingerprint) {
  const clean = fingerprint.trim().toUpperCase();
  if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(clean)) {
    stop('That is not a SHA-256 fingerprint. It looks like 32 pairs of letters and digits with colons between them, for example AB:12:CD:…');
  }
  const links = JSON.parse(fs.readFileSync(assetLinksPath, 'utf8'));
  const list = links[0].target.sha256_cert_fingerprints;
  if (list.includes(clean)) return false;
  list.push(clean);
  fs.writeFileSync(assetLinksPath, `${JSON.stringify(links, null, 2)}\n`);
  return true;
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (hidden) {
      // Show the question, then nothing of what is typed.
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) stop(`Could not start ${command}: ${result.error.message}`);
  return result.status ?? 1;
}

if (process.argv[2] === 'fingerprint') {
  if (!process.argv[3]) stop('Paste the fingerprint after the word fingerprint.');
  const added = addFingerprint(process.argv[3]);
  say(added ? 'Added. Deploy the website (Push to GitHub) so Android can read it.' : 'That fingerprint was already there.');
  process.exit(0);
}

// ---- The build tools: Java 17 and the Android SDK, where Bubblewrap keeps them.
const configPath = path.join(os.homedir(), '.bubblewrap', 'config.json');
let tools;
try {
  tools = JSON.parse(fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/, ''));
} catch {
  stop(
    `The Android build tools are not set up on this computer (no ${configPath}).\n` +
      `Open a terminal in this folder and run:  npx ${BUBBLEWRAP} doctor\n` +
      'Answer Yes when it offers to install Java and the Android SDK, then run this again.',
  );
}
const keytool = path.join(tools.jdkPath, 'bin', win ? 'keytool.exe' : 'keytool');
if (!fs.existsSync(keytool)) stop(`Java was not found at ${tools.jdkPath}. Run:  npx ${BUBBLEWRAP} doctor`);

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const keystore = path.resolve(androidDir, manifest.signingKey.path);
const alias = manifest.signingKey.alias;

say('\nPrintAir for Android');
say(`App ID ${manifest.packageId}, opens https://${manifest.host}, version ${manifest.appVersion} (${manifest.appVersionCode})\n`);

// ---- The signing key. Google Play accepts updates only from whoever holds this file and its password.
let password = process.env.BUBBLEWRAP_KEYSTORE_PASSWORD ?? '';
if (!fs.existsSync(keystore)) {
  say('This computer has no signing key yet, so one will be made now.');
  say('Choose a password of at least 6 characters and keep it somewhere safe: every future');
  say('update of the Android app needs this key file and this password.\n');
  while (!password) {
    const first = await ask('New password: ', { hidden: true });
    if (first.length < 6) {
      say('At least 6 characters, please.');
      continue;
    }
    if ((await ask('Type it again: ', { hidden: true })) !== first) {
      say('Those did not match.');
      continue;
    }
    password = first;
  }
  const made = run(
    keytool,
    ['-genkeypair', '-keystore', keystore, '-alias', alias, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '9125', '-storetype', 'PKCS12',
      '-dname', 'CN=PrintAir, O=PrintAir, C=PH', '-storepass:env', 'PRINTAIR_KEY_PASSWORD', '-keypass:env', 'PRINTAIR_KEY_PASSWORD'],
    { env: { ...process.env, PRINTAIR_KEY_PASSWORD: password } },
  );
  if (made !== 0) stop('The signing key could not be made.');
  say(`\nSigning key saved as ${keystore}`);
  say('Copy that file somewhere safe as well (a USB stick or your password manager). It is never put on GitHub.\n');
} else {
  while (!password) password = await ask('Password of the signing key: ', { hidden: true });
}

const listing = spawnSync(keytool, ['-list', '-v', '-keystore', keystore, '-alias', alias, '-storepass:env', 'PRINTAIR_KEY_PASSWORD'], {
  env: { ...process.env, PRINTAIR_KEY_PASSWORD: password },
  encoding: 'utf8',
});
const fingerprint = /SHA-?256:\s*([0-9A-F:]{95})/i.exec(listing.stdout ?? '')?.[1];
if (listing.status !== 0 || !fingerprint) stop('That password does not open the signing key. Nothing was built.');

// ---- Google Play refuses a file whose version number it has already seen.
const bundle = path.join(androidDir, 'app-release-bundle.aab');
if (fs.existsSync(bundle) && !process.argv.includes('--same-version')) {
  const uploaded = process.argv.includes('--new-version') || /^y/i.test(await ask('Was the last build already uploaded to Google Play? (y/N) '));
  if (uploaded) {
    manifest.appVersionCode += 1;
    manifest.appVersion = `1.0.${manifest.appVersionCode - 1}`;
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    say(`This build is version ${manifest.appVersion} (${manifest.appVersionCode}).`);
  }
}

// ---- Build. The first run downloads Gradle and takes several minutes.
const env = { ...process.env, BUBBLEWRAP_KEYSTORE_PASSWORD: password, BUBBLEWRAP_KEY_PASSWORD: password };
// Bubblewrap starts Gradle as plain 'gradlew.bat', which Windows only finds in the current folder
// when this switch is off. Some setups turn it on, so it is cleared for the build alone.
delete env.NoDefaultCurrentDirectoryInExePath;
const bubblewrap = (...args) => run('npx', ['--yes', BUBBLEWRAP, ...args], { cwd: androidDir, env, shell: win });
say('\nPreparing the Android project (this fetches the icons from the live site)…');
if (bubblewrap('update', '--skipVersionUpgrade') !== 0) stop('The Android project could not be prepared. Is the site online, and are you connected?');
say('\nBuilding and signing…');
if (bubblewrap('build', '--skipPwaValidation') !== 0) stop('The build failed. The messages above say why.');
if (!fs.existsSync(bundle)) stop('The build finished but the app file is missing.');

const added = addFingerprint(fingerprint);
say('\nDone.\n');
say(`Upload to Google Play:   ${bundle}`);
say(`Try on a phone (APK):    ${path.join(androidDir, 'app-release-signed.apk')}`);
say(`\nFingerprint of your signing key:\n  ${fingerprint}`);
say(
  added
    ? '\nIt was added to public/.well-known/assetlinks.json. Push to GitHub so the site serves it.'
    : '\npublic/.well-known/assetlinks.json already lists it.',
);
say('After the first upload, add Google Play\'s own fingerprint too: docs/PLAY-STORE.md, step 5.\n');
