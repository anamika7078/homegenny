'use client';

import { MyNotifications } from '@/components/notifications/my-notifications';

/** Failed quizzes waiting on the trainer for a new date (WP3.13). */
export default function TrainerNotificationsPage() {
  return <MyNotifications subtitle="Failed quizzes that need a new date" />;
}
