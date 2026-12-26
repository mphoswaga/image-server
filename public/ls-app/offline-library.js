(() => {
  "use strict";
  const marker = "ls-offline-teacher";
  const encoder = new TextEncoder(),
    decoder = new TextDecoder();
  let owner = "",
    unlockedKey = null,
    generation = 0,
    database;
  function db() {
    if (!database)
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open("LessonScopeOfflineLessons", 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore("copies", { keyPath: "key" });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    return database;
  }
  async function operation(mode, action) {
    const connection = await db();
    return new Promise((resolve, reject) => {
      const transaction = connection.transaction("copies", mode);
      const request = action(transaction.objectStore("copies"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () =>
        reject(transaction.error || new Error("Local storage is unavailable."));
    });
  }
  const get = (key) => operation("readonly", (store) => store.get(key));
  const prefix = () => owner + ":lesson:";
  const metaPrefix = () => owner + ":meta:";
  function setOwner(id) {
    const next = String(id || "");
    if (owner !== next) {
      unlockedKey = null;
      generation++;
    }
    owner = next;
    try {
      if (owner) localStorage.setItem(marker, owner);
      else localStorage.removeItem(marker);
    } catch {}
  }
  function rememberedOwner() {
    try {
      return localStorage.getItem(marker) || "";
    } catch {
      return "";
    }
  }
  function random(n) {
    return crypto.getRandomValues(new Uint8Array(n));
  }
  async function derive(password, salt) {
    const material = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  }
  async function seal(value, key, identity) {
    const iv = random(12);
    return {
      iv,
      ciphertext: await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(identity) },
        key,
        encoder.encode(JSON.stringify(value)),
      ),
    };
  }
  async function unseal(record, key) {
    return JSON.parse(
      decoder.decode(
        await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: record.iv,
            additionalData: encoder.encode(record.key),
          },
          key,
          record.ciphertext,
        ),
      ),
    );
  }
  function passwordDialog(setup) {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "ols-password";
      dialog.innerHTML =
        '<form method="dialog"><h2></h2><p></p><label>Offline passphrase<input type="password" autocomplete="off" required minlength="8"></label><label class="ols-confirm">Repeat passphrase<input type="password" autocomplete="off" minlength="8"></label><p role="alert" class="ols-error"></p><div class="ols-dialog-actions"><button type="button" class="ols-cancel">Cancel</button><button type="submit" class="ols-primary">Continue</button></div></form>';
      dialog.querySelector("h2").textContent = setup
        ? "Set an offline passphrase"
        : "Unlock offline lessons";
      dialog.querySelector("p").textContent = setup
        ? "Choose at least 8 characters to protect lessons stored on this device. Remember this passphrase for offline access."
        : "Enter the passphrase you chose when saving lessons on this device.";
      const inputs = dialog.querySelectorAll("input");
      dialog.querySelector(".ols-confirm").hidden = !setup;
      inputs[1].required = setup;
      let result = null;
      dialog.querySelector("form").onsubmit = (e) => {
        e.preventDefault();
        if (setup && inputs[0].value !== inputs[1].value) {
          dialog.querySelector(".ols-error").textContent =
            "The passphrases do not match.";
          return;
        }
        result = inputs[0].value;
        dialog.close();
      };
      dialog.querySelector(".ols-cancel").onclick = () => dialog.close();
      dialog.onclose = () => {
        dialog.remove();
        resolve(result);
      };
      document.body.append(dialog);
      dialog.showModal();
      inputs[0].focus();
    });
  }
  let unlocking;
  async function unlock(create = false) {
    if (!owner)
      throw Error("Sign in to LessonScope before saving offline lessons.");
    if (unlockedKey) return unlockedKey;
    if (unlocking) return unlocking;
    const activeOwner = owner,
      activeGeneration = generation;
    const identity = activeOwner + ":vault";
    unlocking = (async () => {
      const vault = await get(identity);
      if (!vault && !create)
        throw Error("No offline lessons have been prepared.");
      const password = await passwordDialog(!vault);
      if (!password) throw Error("Cancelled.");
      const salt = vault?.salt || random(16);
      const key = await derive(password, salt);
      if (owner !== activeOwner || generation !== activeGeneration)
        throw Error("Offline storage changed. Try again.");
      if (vault) {
        try {
          await unseal(vault, key);
        } catch {
          throw Error("Incorrect offline passphrase. Try again.");
        }
      } else {
        const encrypted = await seal("LessonScope", key, identity);
        // Add atomically so another tab cannot overwrite the vault.
        await operation("readwrite", (store) =>
          store.add({ key: identity, salt, ...encrypted }),
        );
      }
      if (owner !== activeOwner || generation !== activeGeneration)
        throw Error("Offline storage changed. Try again.");
      unlockedKey = key;
      return key;
    })().finally(() => {
      unlocking = null;
    });
    return unlocking;
  }
  async function metadata() {
    if (!owner) return [];
    const start = metaPrefix();
    const rows = await operation("readonly", (store) =>
      store.getAll(IDBKeyRange.bound(start, start + "\uffff")),
    );
    return rows.map(({ id, sourceUpdatedAt, savedAt, size }) => ({
      id,
      sourceUpdatedAt,
      savedAt,
      size,
    }));
  }
  async function imageData(path) {
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin)
      throw Error("A slide image is hosted outside LessonScope.");
    const response = await fetch(url, {
      cache: "no-cache",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Error("A slide image could not be downloaded.");
    const blob = await response.blob();
    if (
      !/^image\/(?:png|jpeg|webp|gif|svg\+xml|avif|bmp|x-icon)$/i.test(
        blob.type,
      )
    )
      throw Error("A slide image could not be downloaded.");
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
  async function save(id, onProgress = () => {}) {
    const activeOwner = owner,
      activeGeneration = generation;
    const secret = await unlock(true);
    onProgress("Downloading lesson…");
    const response = await fetch(
      "/api/lesson-workspaces/" + encodeURIComponent(id) + "/offline",
      { cache: "no-store", signal: AbortSignal.timeout(30000) },
    );
    const payload = await response.json();
    if (!response.ok)
      throw Error(payload.error || "Could not download the saved lesson.");
    const images = new Map();
    for (const deck of payload.decks || [])
      for (const slide of deck.slides || []) {
        if (!slide.image) continue;
        if (!images.has(slide.image)) {
          onProgress("Preparing slide images…");
          images.set(slide.image, await imageData(slide.image));
        }
        slide.image = images.get(slide.image);
      }
    if (owner !== activeOwner || generation !== activeGeneration)
      throw Error("Offline storage changed. Try again.");
    const identity = prefix() + id;
    const encrypted = await seal(payload, secret, identity);
    if (owner !== activeOwner || generation !== activeGeneration)
      throw Error("Offline storage changed. Try again.");
    const metaKey = metaPrefix() + id;
    const summary = await seal(
      {
        title: payload.title,
        subject: payload.subject,
        grade: payload.grade,
        hasPlan: !!payload.plans?.length,
        hasDeck: !!payload.decks?.length,
      },
      secret,
      metaKey,
    );
    if (owner !== activeOwner || generation !== activeGeneration)
      throw Error("Offline storage changed. Try again.");
    await operation("readwrite", (store) => {
      store.put({ key: identity, ...encrypted });
      return store.put({
        key: metaKey,
        id,
        sourceUpdatedAt: payload.updatedAt,
        savedAt: new Date().toISOString(),
        size: encrypted.ciphertext.byteLength,
        ...summary,
      });
    });
  }
  async function describe(id) {
    const activeOwner = owner,
      secret = await unlock();
    if (owner !== activeOwner) throw Error("Account changed.");
    const row = await get(metaPrefix() + id);
    if (!row) throw Error("This offline copy has been removed.");
    return unseal(row, secret);
  }
  async function open(id) {
    const activeOwner = owner,
      secret = await unlock();
    if (owner !== activeOwner) throw Error("Account changed.");
    const row = await get(prefix() + id);
    if (!row) throw Error("This offline copy has been removed.");
    const lesson = await unseal(row, secret);
    if (owner !== activeOwner) throw Error("Account changed.");
    return lesson;
  }
  async function remove(id) {
    if (!owner) throw Error("Sign in to manage offline copies.");
    await operation("readwrite", (store) => {
      store.delete(prefix() + id);
      return store.delete(metaPrefix() + id);
    });
  }
  async function clearAll() {
    if (!owner) throw Error("Sign in to manage offline copies.");
    const start = owner + ":";
    generation++;
    unlockedKey = null;
    await operation("readwrite", (store) =>
      store.delete(IDBKeyRange.bound(start, start + "\uffff")),
    );
    unlockedKey = null;
    try {
      localStorage.setItem(
        "ls-offline-reset",
        JSON.stringify({ owner, nonce: crypto.randomUUID() }),
      );
    } catch {}
  }
  window.addEventListener("storage", (event) => {
    if (event.key === "ls-offline-reset" && event.newValue) {
      try {
        if (JSON.parse(event.newValue).owner === owner) {
          generation++;
          unlockedKey = null;
          if (location.pathname === "/ls-app/offline-lessons.html")
            location.reload();
        }
      } catch {}
    }
    if (event.key === marker && event.newValue !== owner) {
      owner = "";
      unlockedKey = null;
      generation++;
      if (location.pathname === "/ls-app/offline-lessons.html")
        location.reload();
    }
  });
  async function prepareViewer() {
    if (!navigator.serviceWorker)
      throw Error("Offline lessons require a supported browser.");
    await navigator.serviceWorker.register("/lesson-worker.js", {
      scope: "/",
      updateViaCache: "none",
    });
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              Error(
                "Offline preparation is taking longer than expected. Try again shortly.",
              ),
            ),
          20000,
        ),
      ),
    ]);
    const controller = navigator.serviceWorker.controller;
    if (!controller)
      throw Error("Refresh LessonScope to finish installing offline lessons.");
    const ready = await new Promise((resolve) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        resolve(false);
      }, 2500);
      channel.port1.onmessage = (event) => {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(event.data === true);
      };
      controller.postMessage({ offlineLessonReady: true }, [channel.port2]);
    });
    if (!ready)
      throw Error(
        "Close and reopen LessonScope to finish installing the offline lesson feature.",
      );
  }
  window.OfflineLessons = {
    setOwner,
    prepareViewer,
    rememberedOwner,
    metadata,
    describe,
    clearAll,
    save,
    open,
    remove,
    unlock,
  };
})();
