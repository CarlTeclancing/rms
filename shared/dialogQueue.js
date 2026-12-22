export function dialogCancelSelection(buttons) {
  const index = buttons.findIndex(button => button.style === 'cancel');
  return index >= 0 ? index : null;
}

export function createDialogQueue() {
  let items = [];
  let nextId = 0;
  const listeners = new Set();
  const notify = () => listeners.forEach(listener => listener());
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot() { return items[0] || null; },
    open(options) {
      return new Promise(resolve => {
        items = [...items, { ...options, id: ++nextId, resolve }];
        notify();
      });
    },
    settle(id, value) {
      if (!items.length || items[0].id !== id) return;
      const current = items[0];
      items = items.slice(1);
      notify();
      current.resolve(value);
    }
  };
}
