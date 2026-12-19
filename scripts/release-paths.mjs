import { join, resolve } from 'node:path';

export function releasePaths(root, tag, outputOverride, targetOverride) {
  return {
    output: resolve(outputOverride ?? join(root, 'dist', tag)),
    target: resolve(targetOverride || join(root, 'target')),
  };
}
