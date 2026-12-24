// The preview and PPTX renderer use the same font size. Conservative advances
// for bold Arial in em units, with a full-em allowance for unknown scripts.
function units(value) {
  let sum = 0;
  for (const c of value.normalize("NFD")) {
    if (/\p{M}/u.test(c)) continue;
    if (" ilI!.,:;'|".includes(c)) sum += 0.29;
    else if ("frt()[]-/".includes(c)) sum += 0.4;
    else if ("MWmw@%".includes(c)) sum += 0.96;
    else if (/[ABCDEFGHJKLMNOPQRSTUVWXYZ]/.test(c)) sum += 0.79;
    else if (/[0-9a-z+?=]/.test(c)) sum += 0.62;
    else sum += 1.05;
  }
  return sum;
}
function fit(frames) {
  for (const frame of frames) {
    if (!frame.objects.length) return null;
    for (const o of frame.objects) {
      if (
        ![o.x, o.y, o.w, o.h].every(Number.isFinite) ||
        o.x < 0 ||
        o.y < 0 ||
        o.w < 0 ||
        o.h < 0 ||
        o.x + o.w > 1000.01 ||
        o.y + o.h > 562.51
      )
        return null;
      if (!o.text) continue;
      if (!Number.isFinite(o.size) || /[\x00-\x1f]/.test(o.text)) return null;
      if (o.text.length === 1) continue;
      const max = Math.floor(
        ((o.font === "Georgia" ? 0.87 : 0.96) * o.w * 0.72) / units(o.text),
      );
      if (max < Math.min(15, o.size)) return null;
      o.size = Math.min(o.size, max);
    }
  }
  return frames;
}
module.exports = { fit, units };
