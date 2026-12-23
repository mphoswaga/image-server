// Only return submission state, never a draft, an answer key or another pupil.
function meetingStatus(
  { roster, assignments },
  teacherId,
  rosterId,
  studentId,
) {
  if (!teacherId || !rosterId || !studentId) return null;
  const group = roster.getRoster(teacherId, rosterId);
  const sid = roster.normalizeStudentId(studentId);
  const matches = group?.students.filter(
    (s) => roster.normalizeStudentId(s.id) === sid,
  );
  if (!sid || matches?.length !== 1) return null;
  const work = [];
  for (const item of assignments.listTeacherAssignments(teacherId)) {
    if (item.rosterId !== group.id || item.status === "draft") continue;
    const a = assignments.getAssignment(item.id);
    if (
      !a ||
      a.teacherId !== teacherId ||
      a.rosterId !== group.id ||
      a.status === "draft"
    )
      continue;
    const submitted = assignments.getSubmission(a.id, sid);
    if (
      !submitted &&
      Array.isArray(a.rosterSnapshot) &&
      a.rosterSnapshot.length &&
      !a.rosterSnapshot.some((s) => roster.normalizeStudentId(s.id) === sid)
    )
      continue;
    const status = assignments.isAbsent(a, sid)
      ? "Absent"
      : submitted
        ? "Submitted"
        : assignments.getDraft(a.id, sid)
          ? "In progress"
          : "Not submitted";
    work.push({
      id: a.id,
      title: a.title,
      subject: a.subject,
      status,
      at: submitted?.submittedAt || a.createdAt,
    });
  }
  return { name: matches[0].name, work };
}
module.exports = meetingStatus;
