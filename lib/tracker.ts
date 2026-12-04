export interface Habit {
  id: string;
  title: string;
}
export interface DailyLog {
  completed_habit_ids: string[];
  notes: string;
  mood: string;
}
export const emptyLog = (): DailyLog => ({
  completed_habit_ids: [],
  notes: "",
  mood: "good",
});
export function localDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function completedHabits(habits: Habit[], log: DailyLog): number {
  const completed = new Set(log.completed_habit_ids);
  return habits.filter((h) => completed.has(h.id)).length;
}

// Existing daily_logs columns allow NULL. Normalize only display/edit state;
// preserve stored text and never write a conversion during page load.
export function normalizeDailyLog(value: unknown): DailyLog {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return emptyLog();
  const row = value as Record<string, unknown>;
  return {
    completed_habit_ids: Array.isArray(row.completed_habit_ids)
      ? row.completed_habit_ids.filter(
          (id): id is string => typeof id === "string",
        )
      : [],
    notes: typeof row.notes === "string" ? row.notes : "",
    mood: typeof row.mood === "string" && row.mood ? row.mood : "good",
  };
}
