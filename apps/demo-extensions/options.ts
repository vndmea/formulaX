import type { HostOptions } from '@formulaxjs/formula-editor/host';

/** Opt in with ?hostExtensions=1 to demonstrate the same extension in each host. */
export function demoHostExtensions(): Pick<HostOptions, 'generateId' | 'codec'> {
  if (new URLSearchParams(location.search).get('hostExtensions') !== '1') return {};
  return {
    generateId: ({ display, existingIds }) => {
      let suffix = 1;
      const prefix = 'demo-' + display + '-';
      while (existingIds.has(prefix + suffix)) suffix += 1;
      return prefix + suffix;
    },
    codec: {
      metadata: { chapter: ['body', 'appendix', 'appendix-v1'] },
      readAttributes: ({ chapter }) => chapter
        ? { chapter: chapter === 'appendix-v1' ? 'appendix' : chapter } : undefined,
      writeAttributes: ({ meta }) => meta?.chapter
        ? { chapter: meta.chapter === 'appendix' ? 'appendix-v1' : meta.chapter } : undefined,
    },
  };
}
