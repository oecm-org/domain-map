// Parses and validates dataset text off the main thread.
import { validateText } from '@domain-map/core';

self.onmessage = (event: MessageEvent<{ text: string }>) => {
  self.postMessage(validateText(event.data.text));
};
