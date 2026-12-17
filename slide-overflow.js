// Distinguish actual pagination from the title, closing slides and videos
// intentionally included in a lesson. Counts refer to the complete deck.
function summary(slides) {
  const total = slides.length;
  const added = slides.filter(s => s._overflowContinuation).length;
  return added ? { original: total - added, added, total } : null;
}
function reviewForExport(original, pages, approvedCount) {
  const overflow = summary(pages);
  if (!overflow && pages.length <= original.length) return null;
  if (Number.isInteger(approvedCount) && approvedCount >= pages.length) return null;
  if (pages.length > original.length && (!overflow || approvedCount >= original.length)) {
    return { original: original.length, added: pages.length - original.length, total: pages.length };
  }
  return overflow;
}
module.exports = { summary, reviewForExport };
