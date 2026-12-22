// The tracking task must exist before any screen: when the phone wakes the app with a location,
// it runs this file and nothing else.
import './src/tracking/task';
import 'expo-router/entry';
