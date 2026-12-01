import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const mode = process.argv[2] ?? 'build';
const webPort = process.env.WEB_PORT ?? '7357';
if (!['build', 'run'].includes(mode)) {
  throw new Error('Gunakan: node scripts/flutter_web.mjs [build|run]');
}

const firebaseConfig = JSON.parse(
  readFileSync('android/app/google-services.json', 'utf8'),
);
const apiKey = firebaseConfig.client?.[0]?.api_key?.[0]?.current_key;
if (!/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey ?? '')) {
  throw new Error(
    'Firebase API key web tidak valid di google-services.json. Build harus memakai key Firebase yang sebenarnya, bukan placeholder.',
  );
}
if (firebaseConfig.project_info?.project_id !== 'geminiflo-3d7f0') {
  throw new Error('google-services.json bukan milik proyek Firebase GEMINIFLO.');
}

const flutterArgs = mode === 'run'
  ? [
      'run',
      '--no-pub',
      '-d', 'web-server',
      '--web-hostname', 'localhost',
      '--web-port', webPort,
      '--dart-define=API_BASE_URL=https://geminiflo-api.vercel.app/api',
    ]
  : ['build', 'web', '--release', '--no-pub'];

flutterArgs.push(`--dart-define=FIREBASE_WEB_API_KEY=${apiKey}`);

const result = spawnSync('flutter', flutterArgs, {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
