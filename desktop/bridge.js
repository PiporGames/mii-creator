(() => {
  const bridge = window.chrome.webview;
  const pending = new Map();
  let nextId = 0;
  bridge.addEventListener("message", ({ data }) => {
    const request = pending.get(data.id);
    if (!request) return;
    pending.delete(data.id);
    if (data.error) request.reject(new Error(data.error));
    else request.resolve(data.result);
  });
  function call(method, args = {}, files) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const message = { id, method, ...args };
      pending.set(id, { resolve, reject });
      try {
        if (files) bridge.postMessageWithAdditionalObjects(message, files);
        else bridge.postMessage(message);
      } catch (error) {
        pending.delete(id);
        reject(error);
      }
    });
  }
  async function load(method, files) {
    const result = await call(method, {}, files);
    if (!result) return undefined;
    return {
      name: result.name,
      bytes: Uint8Array.fromBase64(result.base64),
      write: result.token ? bytes => call("write", { token: result.token, base64: bytes.toBase64() }) : undefined
    };
  }
  window.miiFiles = {
    startup: () => load("startup"),
    open: () => load("open"),
    drop: transfer => load("drop", Array.from(transfer.files))
  };
})();
