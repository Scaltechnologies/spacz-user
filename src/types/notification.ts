/** One entry of the student's activity history (user-service ActivityResponse). */
export interface AppNotification {
  id: string;
  title: string;
  message: string | null;
  postedOn: string;
  validTill: string | null;
}
