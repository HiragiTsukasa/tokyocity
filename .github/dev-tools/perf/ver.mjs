// The address query of a checkout ('9' for ?v=12), read from its index.html: two trees that are compared may carry different ones
import { readFileSync } from 'fs';
export const V = (root) => /\?v=(\d+)/.exec(readFileSync(root + '/index.html', 'utf8'))[1];
