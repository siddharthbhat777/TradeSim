export interface AppNotification {
    id: string;
    message: string;
    referenceId: string;
    actionUrl?: string | null;
    type: string;
    isRead: boolean;
    createdAt: string;
}