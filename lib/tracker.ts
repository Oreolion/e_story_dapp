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
