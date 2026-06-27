import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Alert, Modal } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { subscribeToNotifications, markNotificationRead, markAllRead, deleteNotification, deleteAllNotifications } from '../../services/notificationService';
import { approveShare, declineShare } from '../../services/shareService';
import type { NotificationItem } from '../../types';
import { Button } from '../../components/Button';
import { FadeInView } from '../../components/FadeInView';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';

const typeConfig: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string; gradient: [string, string] }> = {
  usage_alert: { icon: 'water', color: colors.primary, gradient: [colors.primary, colors.primaryLight] },
  bill_ready: { icon: 'receipt', color: colors.warning, gradient: [colors.warning, colors.accentLight] },
  payment_reminder: { icon: 'alarm', color: colors.danger, gradient: [colors.danger, '#EF4444'] },
  cutoff_warning: { icon: 'close-circle', color: colors.danger, gradient: [colors.danger, '#EF4444'] },
  payment_success: { icon: 'checkmark-circle', color: colors.success, gradient: [colors.success, '#22C55E'] },
  tap_action: { icon: 'swap-horizontal', color: colors.secondary, gradient: [colors.secondary, colors.secondaryLight] },
  share_request: { icon: 'share', color: colors.warning, gradient: [colors.warning, colors.accentLight] },
  share_approved: { icon: 'checkmark-circle', color: colors.success, gradient: [colors.success, '#22C55E'] },
  share_declined: { icon: 'close-circle', color: colors.danger, gradient: [colors.danger, '#EF4444'] },
  share_active: { icon: 'checkmark-done', color: colors.primary, gradient: [colors.primary, colors.primaryLight] },
  share_stopped: { icon: 'hand-left', color: colors.textSecondary, gradient: [colors.textSecondary, colors.textLight] },
};

function formatNotificationTime(timestamp: number | undefined | null): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return '';
  const now = Date.now();
  const diff = now - date.getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

export function NotificationsScreen() {
  const { t } = useTranslation();
  const { customerId } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [deleteModal, setDeleteModal] = useState<{ visible: boolean; item: NotificationItem | null }>({ visible: false, item: null });
  const [deleteAllModal, setDeleteAllModal] = useState(false);
  const [busyShareId, setBusyShareId] = useState<number | null>(null);

  useEffect(() => {
    if (!customerId) return;
    return subscribeToNotifications(customerId, setItems);
  }, [customerId]);

  const onPress = async (item: NotificationItem) => {
    if (!customerId || item.read) return;
    await markNotificationRead(customerId, item.id);
  };

  const handleDeleteNotification = (item: NotificationItem) => {
    if (!customerId) return;
    setDeleteModal({ visible: true, item });
  };

  const confirmDeleteNotification = async () => {
    const item = deleteModal.item;
    if (!customerId || !item) return;
    setDeleteModal({ visible: false, item: null });
    try {
      await deleteNotification(customerId, item.id);
      setItems((prev) => prev.filter((n) => n.id !== item.id));
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : 'Failed to delete notification');
    }
  };

  const handleDeleteAll = () => {
    if (!customerId || items.length === 0) return;
    setDeleteAllModal(true);
  };

  const confirmDeleteAll = async () => {
    if (!customerId) return;
    setDeleteAllModal(false);
    try {
      await deleteAllNotifications(customerId);
      setItems([]);
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : 'Failed to delete notifications');
    }
  };

  const handleApproveShare = async (item: NotificationItem) => {
    const shareId = item.metadata?.shareId as number | undefined;
    if (!shareId || !customerId) return;
    setBusyShareId(shareId);
    try {
      await approveShare(shareId);
      await markNotificationRead(customerId, item.id);
      setItems((prev) => prev.filter((n) => n.id !== item.id));
      Alert.alert(t('success'), t('shareApprovedNotification'));
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
    } finally {
      setBusyShareId(null);
    }
  };

  const handleDeclineShare = async (item: NotificationItem) => {
    const shareId = item.metadata?.shareId as number | undefined;
    if (!shareId || !customerId) return;
    setBusyShareId(shareId);
    try {
      await declineShare(shareId);
      await markNotificationRead(customerId, item.id);
      setItems((prev) => prev.filter((n) => n.id !== item.id));
      Alert.alert(t('success'), t('shareDeclinedNotification'));
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
    } finally {
      setBusyShareId(null);
    }
  };

  const unreadCount = items.filter((i) => !i.read).length;

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.primaryDark, colors.primary]} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </View>
          <View>
            <Text style={styles.headerTitle}>{t('notifications')}</Text>
            <Text style={styles.headerSub}>{unreadCount > 0 ? `${unreadCount} ${t('unread')}` : t('allCaughtUp')}</Text>
          </View>
        </View>
        <View style={styles.headerAppRow}>
          <Ionicons name="water" size={10} color="rgba(255,255,255,0.5)" />
          <Text style={styles.headerAppName}>Smart Water Monitoring Application</Text>
        </View>
      </LinearGradient>

      {items.length > 0 && customerId && (
        <FadeInView delay={200}>
          <View style={styles.actionRow}>
            {unreadCount > 0 && (
              <TouchableOpacity style={styles.actionBtn} onPress={() => markAllRead(customerId)}>
                <Ionicons name="checkmark-done" size={16} color={colors.primary} />
                <Text style={styles.actionBtnText}>{t('markAllRead')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.actionBtn, styles.deleteAllBtn]} onPress={handleDeleteAll}>
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
              <Text style={[styles.actionBtnText, { color: colors.danger }]}>{t('deleteAll')}</Text>
            </TouchableOpacity>
          </View>
        </FadeInView>
      )}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <LinearGradient colors={[colors.textLight, colors.border]} style={styles.emptyIcon}>
              <Ionicons name="notifications-off" size={28} color="#fff" />
            </LinearGradient>
            <Text style={styles.emptyTitle}>{t('noNotifications')}</Text>
            <Text style={styles.emptyText}>{t('notificationsEmptyText')}</Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const config = typeConfig[item.type] ?? { icon: 'megaphone' as const, color: colors.textSecondary, gradient: [colors.textSecondary, colors.textLight] as [string, string] };
          const isShareRequest = item.type === 'share_request';
          const shareId = item.metadata?.shareId as number | undefined;
          return (
            <FadeInView delay={200 + index * 60}>
              <View style={[styles.item, !item.read && styles.unread]}>
                <TouchableOpacity
                  style={{ flex: 1, flexDirection: 'row' }}
                  onPress={() => onPress(item)}
                  activeOpacity={0.7}
                >
                  <LinearGradient colors={config.gradient} style={styles.iconWrap}>
                    <Ionicons name={config.icon} size={20} color="#fff" />
                  </LinearGradient>
                  <View style={styles.body}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.title, !item.read && styles.titleUnread]}>{item.title}</Text>
                      {!item.read && <View style={styles.dot} />}
                    </View>
                    <Text style={styles.text}>{item.body}</Text>
                    <Text style={styles.time}>{formatNotificationTime(item.createdAt)}</Text>
                    {isShareRequest && shareId && (
                      <View style={styles.shareActions}>
                        <View style={styles.shareActionBtn}>
                          <Button
                            title={t('approve')}
                            size="sm"
                            onPress={() => handleApproveShare(item)}
                            loading={busyShareId === shareId}
                            icon="checkmark-circle"
                          />
                        </View>
                        <View style={styles.shareActionBtn}>
                          <Button
                            title={t('decline')}
                            size="sm"
                            variant="danger"
                            onPress={() => handleDeclineShare(item)}
                            loading={busyShareId === shareId}
                            icon="close-circle"
                          />
                        </View>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteNotification(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </FadeInView>
          );
        }}
      />
      <Modal visible={deleteModal.visible} transparent animationType="fade" onRequestClose={() => setDeleteModal({ visible: false, item: null })}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('deleteNotification')}</Text>
            <Text style={styles.modalMessage}>Delete "{deleteModal.item?.title}"?</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setDeleteModal({ visible: false, item: null })}>
                <Text style={styles.modalCancelText}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalRemoveBtn} onPress={confirmDeleteNotification}>
                <Text style={styles.modalRemoveText}>{t('delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={deleteAllModal} transparent animationType="fade" onRequestClose={() => setDeleteAllModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Delete All Notifications</Text>
            <Text style={styles.modalMessage}>{t('thisCannotBeUndone')}</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setDeleteAllModal(false)}>
                <Text style={styles.modalCancelText}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalRemoveBtn} onPress={confirmDeleteAll}>
                <Text style={styles.modalRemoveText}>{t('deleteAll')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.lg, borderBottomLeftRadius: borderRadius.xxl, borderBottomRightRadius: borderRadius.xxl, marginBottom: spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSub: { fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  headerAppRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', gap: 4 },
  headerAppName: { fontSize: 10, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  markAllBtn: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, paddingBottom: 0 },
  markAllText: { ...typography.bodyBold, color: colors.primary, marginLeft: spacing.xs },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, paddingBottom: 0 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.surface, gap: spacing.xs },
  actionBtnText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  deleteAllBtn: { backgroundColor: 'rgba(255, 59, 48, 0.1)' },
  list: { padding: spacing.md },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 80 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  emptyTitle: { ...typography.h3, color: colors.text },
  emptyText: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs },
  item: { flexDirection: 'row', backgroundColor: colors.surface, padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  unread: { borderColor: colors.primary, borderWidth: 1.5, backgroundColor: colors.surfaceElevated },
  iconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  body: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { ...typography.caption, color: colors.textSecondary, flex: 1 },
  titleUnread: { ...typography.bodyBold, color: colors.text },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginLeft: spacing.sm },
  text: { ...typography.caption, color: colors.textSecondary, marginTop: 4 },
  time: { ...typography.small, color: colors.textLight, marginTop: 6 },
  deleteBtn: { marginLeft: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.md, backgroundColor: 'rgba(255, 59, 48, 0.1)' },
  shareActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  shareActionBtn: { flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  modalContent: { backgroundColor: colors.background, borderRadius: borderRadius.xl, padding: spacing.lg, width: '100%', maxWidth: 340 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  modalMessage: { fontSize: 14, color: colors.textSecondary, marginBottom: spacing.lg },
  modalActions: { flexDirection: 'row', gap: spacing.sm },
  modalCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  modalCancelText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  modalRemoveBtn: { flex: 1, paddingVertical: 12, borderRadius: borderRadius.md, backgroundColor: colors.danger, alignItems: 'center' },
  modalRemoveText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
