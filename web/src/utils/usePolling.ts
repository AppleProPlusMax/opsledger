import { onBeforeUnmount, onMounted } from 'vue';

/**
 * Visibility-aware polling hook:
 * - Skips ticks while the browser tab is hidden
 * - Prevents overlapping concurrent executions
 * - Triggers an immediate refresh when the tab becomes visible again
 */
export function usePolling(fn: () => Promise<void> | void, intervalMs = 15000) {
  let timer: number | null = null;
  let running = false;

  const run = async () => {
    if (running || document.hidden) return;
    running = true;
    try {
      await fn();
    } finally {
      running = false;
    }
  };

  const onVisibility = () => {
    if (!document.hidden) {
      void run();
    }
  };

  onMounted(() => {
    timer = window.setInterval(() => {
      void run();
    }, intervalMs);
    document.addEventListener('visibilitychange', onVisibility);
  });

  onBeforeUnmount(() => {
    if (timer) window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  });
}
