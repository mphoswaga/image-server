const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const Zip = require("pizzip");
const { extension, demo } = require("../scripts/build-slide-overlay.cjs");
const lab = require("../public/teaching-lab");
const zip = new Zip(extension());
const manifest = JSON.parse(zip.file("manifest.json").asText());
const route = "/presentation/d/SixExamples/localpresent";
function fixture(pathname = route, broken = false) {
  const listeners = {},
    calls = [];
  const window = {
    teachingLab: lab,
    addEventListener(k, h) {
      listeners[k] = h;
    },
    openTeachingBoard(start, { overlay, mount }) {
      assert.ok(mount && overlay);
      calls.push(start);
      return {
        addEventListener(k, h) {
          listeners[k] = h;
        },
      };
    },
  };
  const host = {
    style: {},
    remove() {},
    contentDocument: { body: {} },
    contentWindow: {
      CSSStyleSheet: class {
        replaceSync() {
          if (broken) throw Error();
        }
      },
    },
  };
  const document = { body: { append() {} }, createElement: () => host };
  vm.runInNewContext(zip.file("overlay.js").asText(), {
    window,
    document,
    location: { pathname },
  });
  function click(url, extras = {}) {
    let prevented = false;
    listeners.click?.({
      button: 0,
      isTrusted: true,
      composedPath: () => [
        { localName: "rect" },
        {
          localName: "a",
          getAttribute: (n) => (n === "xlink:href" ? url : null),
        },
      ],
      preventDefault: () => (prevented = true),
      stopImmediatePropagation() {},
      ...extras,
    });
    listeners.close?.();
    return prevented;
  }
  return { calls, click };
}
test("Slides bundle has only local scripts, limited to presentation documents and subframes", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.permissions, undefined);
  assert.equal(manifest.host_permissions, undefined);
  const [script] = manifest.content_scripts;
  assert.deepEqual(script.matches, ["https://docs.google.com/presentation/*"]);
  assert.ok(script.all_frames);
  assert.equal(script.run_at, "document_start");
  for (const name of script.js) new vm.Script(zip.file(name).asText());
  assert.equal(
    fixture("/presentation/d/Example/edit").click(lab.link("clock", [3, 45])),
    false,
  );
});
test("only trusted unmodified clicks on valid LessonScope model links open overlays", () => {
  const { click, calls } = fixture();
  for (const m of lab.models.values()) {
    const v = lab.clean(m);
    assert.ok(click(lab.link(m.id, v)), m.id);
    assert.deepEqual(Array.from(calls.at(-1).v), v);
  }
  const url = lab.link("clock", [3, 45]);
  for (const bad of [
    url + "?foo",
    url.replace("3,45", "3,75"),
    url.replace("clock", "unknown"),
    url.replace("lesson.", "bad."),
    "javascript:alert(1)",
    null,
  ])
    assert.equal(click(bad), false);
  for (const condition of [
    { metaKey: true },
    { ctrlKey: true },
    { button: 1 },
    { isTrusted: false },
  ])
    assert.equal(click(url, condition), false);
  assert.equal(calls.length, lab.models.size);
  assert.equal(fixture(route, true).click(url), false);
});
test("the standalone presentation includes six linked models and no external script dependencies", () => {
  const html = demo();
  const options = JSON.parse(html.match(/const options=(\[.*\]);/)[1]);
  assert.deepEqual(
    options.map((p) => lab.modelFor(p).id),
    ["clock", "fractions", "angle", "water", "words", "network"],
  );
  assert.doesNotMatch(html, /<script[^>]*\ssrc=/);
  new vm.Script(html.split("<script>")[1].split("</script>")[0]);
});
