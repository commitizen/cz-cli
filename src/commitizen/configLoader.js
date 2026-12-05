// The config loader lives in @commitizen/config so adapters can use it without
// depending on commitizen. It stays exported here as
// require('commitizen').configLoader for the adapters that already use it.
export { load } from '@commitizen/config';
