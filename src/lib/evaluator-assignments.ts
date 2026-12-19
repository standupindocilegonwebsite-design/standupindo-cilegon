type AssignmentWindow = {
  created_at: string;
  updated_at: string;
};

type OpenMicSchedule = {
  date: string;
  time: string;
};

export function isGlobalEvaluatorAssignmentEffectiveForOpenMic(
  assignment: AssignmentWindow,
  openMic: OpenMicSchedule,
): boolean {
  const assignmentTimes = [Date.parse(assignment.created_at), Date.parse(assignment.updated_at)]
    .filter(Number.isFinite);
  if (assignmentTimes.length === 0) return false;

  const timeMatch = openMic.time.trim().match(/^(0?[0-9]|1[0-9]|2[0-3])([.:])([0-5][0-9])$/);
  const localTime = timeMatch
    ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[3]}:00`
    : '23:59:59';
  const openMicStart = Date.parse(`${openMic.date}T${localTime}+07:00`);
  const assignmentEffectiveAt = Math.max(...assignmentTimes);

  return Number.isFinite(openMicStart) && openMicStart > assignmentEffectiveAt;
}
