import { existsSync } from 'node:fs';

import type { ConfigContext, ExpoConfig } from 'expo/config';

/** Everything is in app.json. Google's file comes from Firebase, and Android can't receive nudges until it's here. */
const google = './google-services.json';

export default ({ config }: ConfigContext) => (existsSync(google) ? { ...config, android: { ...config.android, googleServicesFile: google } } : config) as ExpoConfig;
