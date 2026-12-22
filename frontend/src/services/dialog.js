import { createDialogQueue } from '../../../shared/dialogQueue.js';

export const dialogQueue = createDialogQueue();
export const confirmDialog = (message, options = {}) => dialogQueue.open({
  title: 'Confirm action', message, confirmLabel: 'Confirm', cancelLabel: 'Cancel',
  kind: 'confirm', destructive: true, ...options
});
export const alertDialog = (message, options = {}) => dialogQueue.open({
  title: 'ChopASAP', message, confirmLabel: 'Got it', kind: 'alert', ...options
});
export const promptDialog = (message, options = {}) => dialogQueue.open({
  title: 'Add details', message, confirmLabel: 'Continue', cancelLabel: 'Cancel',
  inputLabel: 'Details', defaultValue: '', kind: 'prompt', ...options
});
