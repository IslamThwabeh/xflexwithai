import { recentChatActivity, useBudgetedPoll } from "@/hooks/useBudgetedPoll";
import AdminClientProfileSheet from "@/components/admin/AdminClientProfileSheet";
import SupportAiControls from "@/components/admin/SupportAiControls";
import SupportMessageContent from '@/components/SupportMessageContent';
import DashboardLayout from "@/components/DashboardLayout";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Headphones,
  Send,
  Loader2,
  MessageCircle,
  Clock,
  User,
  XCircle,
  PlayCircle,
  Paperclip,
  FileIcon,
  X,
  Search,
  Sparkles,
  AlertTriangle,
  Bot,
  Pencil,
  Trash2,
  Check,
  Copy,
  Reply,
  UserPlus,
  Video,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { useState, useRef, useEffect, useMemo } from "react";
import { toast } from "sonner";
import VoiceRecorder from "@/components/VoiceRecorder";
import AudioPlayer from "@/components/AudioPlayer";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  ADMIN_SUPPORT_INBOX_PATH,
  getAdminSupportConversationId,
  getAdminSupportConversationPath,
  getAdminSupportDraftKey,
} from "@/lib/adminSupportNavigation";
import {
  formatSupportFileSize,
  getSupportMediaKind,
  getVideoDuration,
  MAX_SUPPORT_FILE_BYTES,
  MAX_SUPPORT_IMAGE_BYTES,
  MAX_SUPPORT_VIDEO_BYTES,
  MAX_SUPPORT_VIDEO_SECONDS,
  type SupportMediaKind,
} from "@/lib/supportMedia";
import { copyTextToClipboard } from "@/lib/copyText";

export default function AdminSupport() {
  const { user: currentUser } = useAuth();
  const { t, language } = useLanguage();
  const isRtl = language === 'ar';
  const [, setLocation] = useLocation();
  const search = useSearch();
  const selectedConvId = useMemo(() => getAdminSupportConversationId(search), [search]);
  const [profileUserId, setProfileUserId] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [attachment, setAttachment] = useState<{ name: string; file: File; size: number; kind: SupportMediaKind; duration?: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shouldStickToBottomRef = useRef(true);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchMode, setSearchMode] = useState<"client" | "message">("client");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closed">("all");
  const [activeMenuMsgId, setActiveMenuMsgId] = useState<number | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [deleteReasonCategory, setDeleteReasonCategory] = useState("");
  const [deleteReasonDetails, setDeleteReasonDetails] = useState("");
  const [replyToMessageId, setReplyToMessageId] = useState<number | null>(null);
  const selectedConvIdRef = useRef<number | null>(selectedConvId);
  selectedConvIdRef.current = selectedConvId;
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isPageVisible, setIsPageVisible] = useState(
    () => typeof document === "undefined" || document.visibilityState === "visible",
  );
  const [liveMessages, setLiveMessages] = useState<any[]>([]);
  const [changeCursor, setChangeCursor] = useState({
    afterMessageId: 0,
    changedAfter: new Date().toISOString(),
  });
  const trpcUtils = trpc.useUtils();
  const { data: adminCheck } = trpc.auth.isAdmin.useQuery();
  const isAdmin = !!adminCheck?.isAdmin;
  const { data: assignmentOptions = [] } = trpc.supportChat.assignmentOptions.useQuery();
  const assigneeById = useMemo(
    () => new Map(assignmentOptions.map((member) => [member.id, member.name || member.email])),
    [assignmentOptions],
  );
  const [olderConversationPages, setOlderConversationPages] = useState<any[]>([]);
  const [loadingMoreConversations, setLoadingMoreConversations] = useState(false);
  const [olderMessagePages, setOlderMessagePages] = useState<any[]>([]);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const wasPageVisibleRef = useRef(isPageVisible);
  const trimmedDebouncedSearch = debouncedSearch.trim();
  const inboxSearchMinLength = searchMode === "message" ? 4 : 2;
  const hasActiveInboxSearch = trimmedDebouncedSearch.length >= inboxSearchMinLength;
  const inboxSearchQuery = hasActiveInboxSearch
    ? searchMode === "message"
      ? `msg:${trimmedDebouncedSearch}`
      : trimmedDebouncedSearch
    : undefined;

  const clearSelectedConversation = () => {
    shouldStickToBottomRef.current = true;
    setLocation(ADMIN_SUPPORT_INBOX_PATH);
  };

  const handleConversationSelect = (conversationId: number) => {
    shouldStickToBottomRef.current = true;
    setLocation(getAdminSupportConversationPath(conversationId));
  };

  const updateReplyDraft = (value: string) => {
    setReply(value);
    if (!selectedConvId || typeof window === "undefined") return;

    try {
      if (value) sessionStorage.setItem(getAdminSupportDraftKey(selectedConvId), value);
      else sessionStorage.removeItem(getAdminSupportDraftKey(selectedConvId));
    } catch {
      // Draft persistence is best-effort; replying must keep working if storage is unavailable.
    }
  };

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const handleVisibility = () => setIsPageVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  const {
    data: inboxData,
    isLoading: loadingConvs,
    refetch: refetchConvs,
  } = trpc.supportChat.inboxPage.useQuery(
    {
      limit: 30,
      status: statusFilter,
      search: inboxSearchQuery,
    },
    {
      refetchInterval: isPageVisible && !hasActiveInboxSearch ? 60_000 : false,
      refetchOnWindowFocus: !hasActiveInboxSearch,
    },
  );

  const conversations = useMemo(() => {
    const rows = [
      ...(inboxData?.items ?? []),
      ...olderConversationPages.flatMap((page) => page.items),
    ];
    return Array.from(new Map(rows.map((conversation) => [conversation.id, conversation])).values());
  }, [inboxData, olderConversationPages]);
  const filteredConversations = conversations;
  const inboxAggregates = inboxData?.aggregates ?? {
    total: 0,
    open: 0,
    closed: 0,
    unread: 0,
    escalated: 0,
  };
  const conversationNextCursor = olderConversationPages.length
    ? olderConversationPages.at(-1)?.nextCursor
    : inboxData?.nextCursor;
  const hasNextConversations = Boolean(conversationNextCursor);

  useEffect(() => {
    setOlderConversationPages([]);
  }, [debouncedSearch, searchMode, statusFilter]);

  const fetchNextConversations = async () => {
    if (!conversationNextCursor || loadingMoreConversations) return;
    setLoadingMoreConversations(true);
    try {
      const page = await trpcUtils.client.supportChat.inboxPage.query({
        limit: 30,
        status: statusFilter,
        search: inboxSearchQuery,
        cursor: conversationNextCursor,
      });
      setOlderConversationPages((current) => [...current, page]);
    } finally {
      setLoadingMoreConversations(false);
    }
  };

  const selectedConversationSummary = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedConvId) ?? null,
    [conversations, selectedConvId],
  );

  useEffect(() => {
    const rawConversationId = new URLSearchParams(search).get("conversationId");
    if (rawConversationId && selectedConvId === null) {
      setLocation(ADMIN_SUPPORT_INBOX_PATH, { replace: true });
    }
  }, [search, selectedConvId, setLocation]);

  useEffect(() => {
    let savedDraft = "";
    if (selectedConvId && typeof window !== "undefined") {
      try {
        savedDraft = sessionStorage.getItem(getAdminSupportDraftKey(selectedConvId)) ?? "";
      } catch {
        // Continue with an empty draft when browser storage is unavailable.
      }
    }

    setReply(savedDraft);
    setAttachment(null);
    setReplyToMessageId(null);
  }, [selectedConvId]);

  const {
    data: messageHistoryData,
    isLoading: loadingMessages,
    refetch: refetchMessages,
    dataUpdatedAt: historyUpdatedAt,
  } = trpc.supportChat.messageHistory.useQuery(
    { conversationId: selectedConvId!, limit: 50 },
    {
      enabled: !!selectedConvId,
      refetchOnWindowFocus: false,
    },
  );

  const historyMessages = useMemo(
    () => [
      ...(messageHistoryData?.messages ?? []),
      ...olderMessagePages.flatMap((page) => page.messages),
    ],
    [messageHistoryData, olderMessagePages],
  );
  const historyConversation = messageHistoryData?.conversation;
  const messageNextCursor = olderMessagePages.length
    ? olderMessagePages.at(-1)?.nextCursor
    : messageHistoryData?.nextCursor;
  const hasOlderMessages = Boolean(messageNextCursor);

  const fetchOlderMessages = async () => {
    if (!selectedConvId || !messageNextCursor || loadingOlderMessages) return;
    setLoadingOlderMessages(true);
    const container = messagesContainerRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    try {
      const page = await trpcUtils.client.supportChat.messageHistory.query({
        conversationId: selectedConvId,
        limit: 50,
        cursor: messageNextCursor,
      });
      setOlderMessagePages((current) => [...current, page]);
      window.requestAnimationFrame(() => {
        if (container) container.scrollTop += container.scrollHeight - previousHeight;
      });
    } finally {
      setLoadingOlderMessages(false);
    }
  };
  const highestLoadedMessageId = useMemo(
    () => Math.max(0, ...historyMessages.map((message) => message.id), ...liveMessages.map((message) => message.id)),
    [historyMessages, liveMessages],
  );

  const changesQuery = trpc.supportChat.messageChanges.useQuery(
    {
      conversationId: selectedConvId!,
      afterMessageId: Math.max(changeCursor.afterMessageId, highestLoadedMessageId),
      changedAfter: changeCursor.changedAfter,
    },
    {
      enabled: Boolean(selectedConvId && messageHistoryData && isPageVisible),
      refetchInterval: false,
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: true,
    },
  );

  useBudgetedPoll(
    Boolean(selectedConvId && messageHistoryData && isPageVisible),
    recentChatActivity(historyMessages.slice(0, 1)) || recentChatActivity(liveMessages),
    changesQuery.refetch,
  );
  useEffect(() => {
    const wasVisible = wasPageVisibleRef.current;
    wasPageVisibleRef.current = isPageVisible;
    if (!wasVisible && isPageVisible) {
      if (!hasActiveInboxSearch) void refetchConvs();
      if (selectedConvId) {
        void refetchMessages();
        void changesQuery.refetch();
      }
    }
  }, [isPageVisible, selectedConvId, hasActiveInboxSearch, refetchConvs, refetchMessages, changesQuery.refetch]);

  useEffect(() => {
    setLiveMessages([]);
    setOlderMessagePages([]);
    setChangeCursor({ afterMessageId: 0, changedAfter: new Date().toISOString() });
  }, [selectedConvId]);

  useEffect(() => {
    const result = changesQuery.data;
    if (!result) return;
    if (result.messages.length) {
      setLiveMessages((current) => {
        const merged = new Map(current.map((message) => [message.id, message]));
        for (const message of result.messages) merged.set(message.id, message);
        return Array.from(merged.values());
      });
    }
    setChangeCursor({
      afterMessageId: Math.max(
        changeCursor.afterMessageId,
        ...result.messages.map((message) => message.id),
        highestLoadedMessageId,
      ),
      changedAfter: changeCursor.changedAfter,
    });
  }, [changesQuery.data]);

  const selectedMessages = useMemo(() => {
    const merged = new Map(historyMessages.map((message) => [message.id, message]));
    for (const message of liveMessages) merged.set(message.id, message);
    return Array.from(merged.values()).sort((left, right) => {
      const timeDifference = new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
      return timeDifference || right.id - left.id;
    });
  }, [historyMessages, liveMessages]);

  const changedConversation = changesQuery.data?.conversation?.id === selectedConvId ? changesQuery.data.conversation : null;
  const selectedConversation = historyConversation && changedConversation
    ? { ...historyConversation, ...((changedConversation.aiStateVersion ?? 0) > (historyConversation.aiStateVersion ?? 0)
      || ((changedConversation.aiStateVersion ?? 0) === (historyConversation.aiStateVersion ?? 0) && changesQuery.dataUpdatedAt > historyUpdatedAt)
      ? changedConversation : {}) }
    : historyConversation ?? changedConversation;
  const selectedData = selectedConversation
    ? { conversation: selectedConversation, messages: selectedMessages }
    : undefined;

  const replyMutation = trpc.supportChat.reply.useMutation({
    onSuccess: (_result, variables) => {
      try {
        sessionStorage.removeItem(getAdminSupportDraftKey(variables.conversationId));
      } catch {
        // The reply succeeded; storage cleanup must not affect the support workflow.
      }
      if (selectedConvIdRef.current === variables.conversationId) setReply("");
      setReplyToMessageId(null);
      refetchMessages();
      refetchConvs();
    },
    onError: (err) => toast.error(err.message),
  });

  const closeMutation = trpc.supportChat.close.useMutation({
    onSuccess: () => {
      toast.success(isRtl ? 'تم إغلاق المحادثة' : 'Conversation closed');
      clearSelectedConversation();
      refetchConvs();
    },
    onError: (err) => toast.error(err.message),
  });

  const reopenMutation = trpc.supportChat.reopen.useMutation({
    onSuccess: () => {
      toast.success(isRtl ? 'تم إعادة فتح المحادثة' : 'Conversation reopened');
      refetchConvs();
      refetchMessages();
    },
    onError: (err) => toast.error(err.message),
  });

  const assignMutation = trpc.supportChat.assign.useMutation({
    onSuccess: () => {
      toast.success(isRtl ? 'تم تحديث مسؤول المحادثة' : 'Conversation assignment updated');
      refetchConvs();
      refetchMessages();
    },
    onError: (err) => toast.error(err.message),
  });

  const latestClientMessage = selectedMessages.find(m => m.senderType === "client" && !m.deletedAt);
  const suggestReplyMutation = trpc.supportChat.suggestReply.useMutation({
    onMutate: () => ({ latest: selectedMessages[0]?.id, edited: latestClientMessage?.editedAt }),
    onSuccess: (data, variables, snapshot) => {
      if (selectedConvIdRef.current !== variables.conversationId) return;
      if (reply || data.clientMessageId !== latestClientMessage?.id ||
          snapshot?.latest !== selectedMessages[0]?.id || snapshot?.edited !== latestClientMessage?.editedAt) {
        toast.info(isRtl ? 'تغيّرت المحادثة أو المسودة. راجع آخر رسالة.' : 'The chat or draft changed. Review the latest message.');
        return;
      }
      updateReplyDraft(data.suggestion);
      toast.success(isRtl ? 'راجع المسودة قبل إرسالها' : 'Review the draft before sending');
    },
    onError: (err) => toast.error(err.message),
  });

  const editMessageMutation = trpc.supportChat.editMessage.useMutation({
    onSuccess: () => {
      setEditingMsgId(null);
      setEditContent("");
      refetchMessages();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMessageMutation = trpc.supportChat.deleteMessage.useMutation({
    onSuccess: () => {
      setActiveMenuMsgId(null);
      setDeleteTargetId(null);
      setDeleteReasonCategory("");
      setDeleteReasonDetails("");
      refetchMessages();
      void trpcUtils.supportChat.messageDeletionAudits.invalidate();
      toast.success(isRtl ? 'تم حذف الرسالة وتسجيل السبب' : 'Message deleted and audited');
    },
    onError: (err) => toast.error(err.message),
  });

  const deletionAuditsQuery = trpc.supportChat.messageDeletionAudits.useQuery(
    { conversationId: selectedConvId ?? 0 },
    { enabled: Boolean(selectedConvId) },
  );
  const deletionAuditByMessageId = useMemo(
    () => new Map((deletionAuditsQuery.data ?? []).map((audit) => [audit.messageId, audit])),
    [deletionAuditsQuery.data],
  );
  const openDeleteDialog = (messageId: number) => {
    setDeleteTargetId(messageId);
    setDeleteReasonCategory("");
    setDeleteReasonDetails("");
    setActiveMenuMsgId(null);
  };

  const uploadMutation = trpc.supportChat.uploadAttachment.useMutation();
  const selectedConversationUserId = selectedData?.conversation?.userId ?? selectedConversationSummary?.userId ?? null;

  // --- New conversation dialog (support-initiated outreach) ---
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState("");
  const [newChatDebounced, setNewChatDebounced] = useState("");
  const [newChatUserId, setNewChatUserId] = useState<number | null>(null);
  const [newChatMessage, setNewChatMessage] = useState("");
  const newChatMessageText = newChatMessage.trim();

  useEffect(() => {
    const t = setTimeout(() => setNewChatDebounced(newChatSearch.trim()), 250);
    return () => clearTimeout(t);
  }, [newChatSearch]);

  const { data: newChatResults, isFetching: newChatSearching, error: newChatSearchError } = trpc.supportDashboard.searchClients.useQuery(
    { query: newChatDebounced },
    { enabled: newChatOpen && newChatDebounced.length >= 2 },
  );

  const startConversationMutation = trpc.supportChat.startConversationForUser.useMutation({
    onSuccess: (result) => {
      toast.success(isRtl ? 'تم بدء المحادثة وإرسال أول رسالة' : 'Conversation started and first message sent');
      setNewChatOpen(false);
      setNewChatSearch("");
      setNewChatDebounced("");
      setNewChatUserId(null);
      setNewChatMessage("");
      refetchConvs();
      handleConversationSelect(result.conversationId);
    },
    onError: (err) => toast.error(err.message),
  });

  const uploadFileToR2 = async (file: File | Blob, fileName: string, contentType: string, attachmentType: 'file' | 'voice' | 'video', attachmentDuration?: number) => {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const base64 = btoa(binary);
    return uploadMutation.mutateAsync({ fileData: base64, fileName, contentType, attachmentType, attachmentDuration });
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const kind = getSupportMediaKind({ contentType: file.type, name: file.name });
    if (kind === "image" && file.size > MAX_SUPPORT_IMAGE_BYTES) {
      toast.error(isRtl ? 'حجم الصورة أكبر من 5 ميجابايت' : 'Image size exceeds 5MB');
      return;
    }
    if (kind === "video") {
      if (file.size > MAX_SUPPORT_VIDEO_BYTES) {
        toast.error(isRtl ? 'حجم الفيديو أكبر من 100 ميجابايت' : 'Video size exceeds 100MB');
        return;
      }
      try {
        const duration = await getVideoDuration(file);
        if (duration >= MAX_SUPPORT_VIDEO_SECONDS) {
          toast.error(isRtl ? 'يجب أن يكون الفيديو أقل من دقيقة واحدة' : 'Video must be shorter than one minute');
          return;
        }
        setAttachment({ name: file.name, file, size: file.size, kind, duration });
      } catch {
        toast.error(isRtl ? 'تعذر قراءة مدة الفيديو. جرّب ملف فيديو آخر.' : 'Could not read video length. Try another video file.');
      }
      return;
    }
    if (file.size > MAX_SUPPORT_FILE_BYTES) {
      toast.error(isRtl ? 'الملف كبير جداً (الحد الأقصى 5MB)' : 'File too large (max 5MB)');
      return;
    }
    setAttachment({ name: file.name, file, size: file.size, kind });
  };

  const formatConversationSummaryTimestamp = (value?: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    if (isNaN(date.getTime())) return null;
    return date.toLocaleString(isRtl ? 'ar-EG' : 'en-US');
  };

  const scrollToBottom = () => {
    const container = messagesContainerRef.current;
    messagesEndRef.current?.scrollIntoView({ block: 'end' });
    if (!container) return;

    container.scrollTop = container.scrollHeight;
    shouldStickToBottomRef.current = true;
  };

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldStickToBottomRef.current = distanceFromBottom <= 96;
  };

  useEffect(() => {
    if (!selectedConvId || !(selectedData?.messages?.length ?? 0) || !shouldStickToBottomRef.current) return;

    const frame = window.requestAnimationFrame(() => {
      scrollToBottom();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [selectedConvId, selectedData?.messages?.length]);

  // Date separator helper for grouping chat messages by day
  const getDateLabel = (dateStr: string) => {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(d, today)) return isRtl ? 'اليوم' : 'Today';
    if (sameDay(d, yesterday)) return isRtl ? 'أمس' : 'Yesterday';
    return d.toLocaleDateString(isRtl ? 'ar-EG' : 'en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  const handleSendReply = async () => {
    const trimmed = reply.trim();
    if ((!trimmed && !attachment) || !selectedConvId) return;
    try {
      shouldStickToBottomRef.current = true;
      setUploading(true);
      let attachmentUrl: string | undefined;
      let attachmentName: string | undefined;
      let attachmentSize: number | undefined;
      let attachmentType: 'file' | 'video' | undefined;
      let attachmentDuration: number | undefined;
      if (attachment) {
        attachmentType = attachment.kind === "video" ? "video" : "file";
        attachmentDuration = attachment.kind === "video" ? attachment.duration : undefined;
        const uploaded = await uploadFileToR2(
          attachment.file,
          attachment.name,
          attachment.file.type || 'application/octet-stream',
          attachmentType,
          attachmentDuration,
        );
        attachmentUrl = uploaded.url;
        attachmentName = attachment.name;
        attachmentSize = uploaded.size;
      }
      replyMutation.mutate({
        conversationId: selectedConvId,
        content: trimmed || (attachment ? `📎 ${attachment.name}` : ''),
        replyToMessageId: replyToMessageId || undefined,
        attachmentUrl,
        attachmentName,
        attachmentSize,
        attachmentType,
        attachmentDuration,
      });
      setAttachment(null);
    } catch {
      toast.error(isRtl ? 'فشل رفع الملف' : 'Failed to upload file');
    } finally {
      setUploading(false);
    }
  };

  const handleVoiceRecording = async (blob: Blob, durationSec: number) => {
    if (!selectedConvId) return;
    try {
      shouldStickToBottomRef.current = true;
      setUploading(true);
      const ext = blob.type.includes('webm') ? 'webm' : 'mp4';
      const uploaded = await uploadFileToR2(blob, `voice-note.${ext}`, blob.type, 'voice');
      replyMutation.mutate({
        conversationId: selectedConvId,
        content: isRtl ? '🎤 رسالة صوتية' : '🎤 Voice note',
        replyToMessageId: replyToMessageId || undefined,
        attachmentUrl: uploaded.url,
        attachmentName: `voice-note.${ext}`,
        attachmentType: 'voice',
        attachmentDuration: Math.round(durationSec),
      });
    } catch {
      toast.error(isRtl ? 'فشل رفع الرسالة الصوتية' : 'Failed to upload voice note');
    } finally {
      setUploading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendReply();
    }
  };

  const totalOpen = inboxAggregates.open;
  const totalUnread = inboxAggregates.unread;
  const totalEscalated = inboxAggregates.escalated;
  const allMessagesForDisplay = [...(selectedData?.messages ?? [])].reverse();
  const messagesForDisplay = allMessagesForDisplay;
  const supportMessages = selectedData?.messages ?? [];
  const messageMap = new Map(supportMessages.map((msg) => [msg.id, msg]));
  const replyTarget = replyToMessageId ? messageMap.get(replyToMessageId) : undefined;

  const formatReplyPreview = (target: typeof supportMessages[number] | undefined) => {
    if (!target) return isRtl ? 'رسالة غير متاحة' : 'Message unavailable';
    if ((target as any).deletedAt) return isRtl ? 'رسالة محذوفة' : 'Deleted message';
    if ((target as any).attachmentType === 'voice') return isRtl ? 'رسالة صوتية' : 'Voice message';
    if ((target as any).attachmentType === 'video') return isRtl ? 'فيديو قصير' : 'Short video';
    return target.content;
  };

  const copyMessage = async (content: string) => {
    const copied = await copyTextToClipboard(content);
    if (copied) {
      toast.success(isRtl ? 'تم نسخ الرسالة' : 'Message copied');
    } else {
      toast.error(isRtl ? 'تعذر نسخ الرسالة' : 'Failed to copy message');
    }
  };

  const startReply = (messageId: number) => {
    setReplyToMessageId(messageId);
    setActiveMenuMsgId(null);
  };

  return (
    <DashboardLayout>
      <div
        className={selectedConvId
          ? "h-[calc(100dvh-6rem)] overflow-hidden lg:flex lg:h-[calc(100dvh-7rem)] lg:flex-col lg:gap-4"
          : "space-y-4"}
      >
        <div className={selectedConvId ? "hidden lg:block" : undefined}>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Headphones className="h-6 w-6" /> {t('admin.support.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('admin.support.subtitle')}
          </p>
        </div>

        {/* Summary cards — clickable to filter */}
        <div className={`${selectedConvId ? "hidden lg:grid" : "grid"} grid-cols-2 gap-2 md:grid-cols-4`}>
          <button
            onClick={() => setStatusFilter("open")}
            className={`rounded-lg border px-3 py-2 text-center transition hover:shadow-sm ${statusFilter === "open" ? "ring-2 ring-inset ring-emerald-400 bg-emerald-50" : "bg-white"}`}
          >
            <p className="text-lg font-bold">{totalOpen}</p>
            <p className="text-[11px] text-muted-foreground leading-tight">{t('admin.support.openConvos')}</p>
          </button>
          <button
            onClick={() => { setStatusFilter("all"); /* unread has no direct filter — show all */ }}
            className={`rounded-lg border px-3 py-2 text-center transition hover:shadow-sm bg-white`}
          >
            <p className={`text-lg font-bold ${totalUnread > 0 ? 'text-red-600' : ''}`}>{totalUnread}</p>
            <p className="text-[11px] text-muted-foreground leading-tight">{t('admin.support.unread')}</p>
          </button>
          <button
            onClick={() => setStatusFilter("all")}
            className={`rounded-lg border px-3 py-2 text-center transition hover:shadow-sm ${totalEscalated > 0 ? "border-amber-300 bg-amber-50" : "bg-white"}`}
          >
            <p className={`text-lg font-bold ${totalEscalated > 0 ? 'text-amber-600' : ''}`}>{totalEscalated}</p>
            <p className="text-[11px] text-muted-foreground leading-tight flex items-center justify-center gap-1">
              <AlertTriangle className="h-3 w-3" />
              {isRtl ? 'طلب وكيل بشري' : 'Escalated'}
            </p>
          </button>
          <button
            onClick={() => setStatusFilter("all")}
            className={`rounded-lg border px-3 py-2 text-center transition hover:shadow-sm ${statusFilter === "all" ? "ring-2 ring-inset ring-emerald-400 bg-emerald-50" : "bg-white"}`}
          >
            <p className="text-lg font-bold">{inboxAggregates.total}</p>
            <p className="text-[11px] text-muted-foreground leading-tight">{t('admin.support.totalConvos')}</p>
          </button>
        </div>

        <div
          className={`grid min-h-0 grid-cols-1 gap-4 lg:grid-cols-3 ${
            selectedConvId
              ? "h-full lg:h-auto lg:flex-1"
              : "lg:h-[calc(100dvh-17rem)] lg:min-h-[600px]"
          }`}
        >
          {/* Conversation list — hidden on mobile when a conversation is selected */}
          <Card className={`gap-0 py-0 lg:col-span-1 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden ${selectedConvId ? 'hidden lg:flex' : ''}`}>
            <CardHeader className="shrink-0 pb-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-lg">{t('admin.support.convos')}</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-xs"
                  onClick={() => setNewChatOpen(true)}
                >
                  <UserPlus className="h-3.5 w-3.5 mr-1" />
                  {isRtl ? 'محادثة جديدة' : 'New chat'}
                </Button>
              </div>
              <div className="flex gap-2">
                <Select
                  value={searchMode}
                  onValueChange={(value) => {
                    setSearchMode(value as "client" | "message");
                    setSearchInput("");
                    setDebouncedSearch("");
                  }}
                >
                  <SelectTrigger className="h-9 w-[112px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="client">{isRtl ? "عميل" : "Client"}</SelectItem>
                    <SelectItem value="message">{isRtl ? "رسائل" : "Messages"}</SelectItem>
                  </SelectContent>
                </Select>
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={searchMode === "message"
                      ? (isRtl ? 'البحث في الرسائل' : 'Search messages')
                      : (isRtl ? 'البحث بالاسم أو البريد' : 'Search name or email')}
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="h-9 pl-9 pr-9 text-sm"
                  />
                  {searchInput && (
                    <button
                      onClick={() => setSearchInput("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {/* Status filter */}
              <div className="flex gap-1">
                {(["all", "open", "closed"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`px-3 py-1 text-xs rounded-full transition ${
                      statusFilter === s
                        ? "bg-emerald-100 text-emerald-700 font-medium"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {s === "all" ? (isRtl ? 'الكل' : 'All') : s === "open" ? (isRtl ? 'مفتوح' : 'Open') : (isRtl ? 'مغلق' : 'Closed')}
                    {s === "all" && ` (${inboxAggregates.total})`}
                    {s === "open" && ` (${totalOpen})`}
                    {s === "closed" && ` (${inboxAggregates.closed})`}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="p-0 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
              {loadingConvs ? (
                <p className="text-center text-muted-foreground py-8">{t('admin.loading')}</p>
              ) : filteredConversations.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">
                  {hasActiveInboxSearch ? (
                    <div>
                      <Search className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">{isRtl ? `لا توجد محادثات تطابق "${debouncedSearch}"` : `No conversations match "${debouncedSearch}"`}</p>
                    </div>
                  ) : (
                    <p>{t('admin.support.noConvos')}</p>
                  )}
                </div>
              ) : (
                <div className="max-h-[600px] divide-y overflow-y-auto overscroll-contain lg:h-full lg:max-h-none">
                  {filteredConversations.map((conv) => (
                    <button
                      key={conv.id}
                      onClick={() => handleConversationSelect(conv.id)}
                      className={`w-full text-start p-3 hover:bg-gray-50 transition ${
                        selectedConvId === conv.id ? "bg-emerald-50 border-r-2 border-emerald-600" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-r from-emerald-500 to-amber-500 flex items-center justify-center text-white text-xs font-semibold">
                            {(conv.userName ?? conv.userEmail ?? "?").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-sm truncate max-w-[140px]">
                              {conv.userName || conv.userEmail}
                            </p>
                            <p className="text-xs text-muted-foreground truncate max-w-[140px]">
                              {conv.userEmail}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {(conv as any).needsHuman && (
                            <Badge className="bg-amber-500 text-white text-xs animate-pulse">
                              <AlertTriangle className="h-3 w-3 mr-0.5" />
                              {isRtl ? 'بحاجة رد بشري' : 'Needs Human'}
                            </Badge>
                          )}
                          {conv.assignedTo ? (
                            <Badge variant="outline" className="text-xs">
                              <User className="h-3 w-3 me-0.5" />
                              {assigneeById.get(conv.assignedTo) || `#${conv.assignedTo}`}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs text-gray-500">
                              {isRtl ? 'غير معيّنة' : 'Unassigned'}
                            </Badge>
                          )}
                          {conv.status === "open" ? (
                            <Badge variant="default" className="bg-green-100 text-green-800 text-xs">
                              {t('admin.support.open')}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-xs">
                              {t('admin.support.closed')}
                            </Badge>
                          )}
                          {(conv.unreadCount ?? 0) > 0 && (
                            <Badge className="bg-red-500 text-white text-xs min-w-[20px] justify-center">
                              {conv.unreadCount}
                            </Badge>
                          )}
                        </div>
                      </div>
                      {conv.lastMessage && (
                        <p className="text-xs text-muted-foreground truncate mt-1">
                          {conv.lastMessage.senderType === "client" ? (isRtl ? 'العميل: ' : 'Client: ')
                            : conv.lastMessage.senderType === "bot" ? (isRtl ? '🤖 الذكاء: ' : '🤖 AI: ')
                            : (isRtl ? 'أنت: ' : 'You: ')}
                          {conv.lastMessage.content}
                        </p>
                      )}
                      {formatConversationSummaryTimestamp(conv.summaryTimestamp) && (
                        <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatConversationSummaryTimestamp(conv.summaryTimestamp)}
                        </p>
                      )}
                    </button>
                  ))}
                  {hasNextConversations && (
                    <div className="p-3 text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loadingMoreConversations}
                        onClick={() => void fetchNextConversations()}
                      >
                        {loadingMoreConversations && <Loader2 className="h-4 w-4 animate-spin" />}
                        {isRtl ? 'تحميل المزيد' : 'Load more'}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Message view — full width on mobile when conversation selected */}
          <Card className={`min-h-0 h-full gap-0 overflow-hidden py-0 lg:col-span-2 flex flex-col ${!selectedConvId ? 'hidden lg:flex' : ''}`}>
            {!selectedConvId ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground">
                <div className="text-center">
                  <MessageCircle className="h-12 w-12 mx-auto mb-3 opacity-40" />
                  <p>{t('admin.support.selectConvo')}</p>
                </div>
              </div>
            ) : (
              <>
                {/* Conversation header */}
                <CardHeader className="z-10 shrink-0 border-b bg-white px-3 py-2 [.border-b]:pb-2 dark:bg-slate-950">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9 shrink-0 gap-1.5 px-2"
                      type="button"
                      onClick={clearSelectedConversation}
                      aria-label={isRtl ? 'العودة إلى المحادثات' : 'Back to conversations'}
                    >
                      {isRtl ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
                      <span>{isRtl ? 'المحادثات' : 'Conversations'}</span>
                    </Button>
                    <p className="font-medium text-sm flex-1 min-w-0">
                      {(selectedConversation as any)?.userName ??
                        (selectedConversation as any)?.userEmail ??
                        selectedConversationSummary?.userName ??
                        selectedConversationSummary?.userEmail}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-1.5 sm:ps-10">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs px-2"
                      onClick={() => selectedConversationUserId && setProfileUserId(selectedConversationUserId)}
                      disabled={!selectedConversationUserId}
                    >
                      <User className="h-3 w-3 me-1" />
                      {isRtl ? 'ملف العميل' : 'Profile'}
                    </Button>
                    {isAdmin ? (
                      <Select
                        value={selectedData?.conversation?.assignedTo ? String(selectedData.conversation.assignedTo) : 'unassigned'}
                        onValueChange={(value) => assignMutation.mutate({
                          conversationId: selectedConvId!,
                          assignedTo: value === 'unassigned' ? null : Number(value),
                          reason: value === 'unassigned' ? 'Admin unassigned conversation' : 'Admin assigned conversation',
                        })}
                        disabled={assignMutation.isPending}
                      >
                        <SelectTrigger className="h-7 w-[140px] sm:w-[180px] text-xs">
                          <SelectValue className="min-w-0 truncate" placeholder={isRtl ? 'تعيين المسؤول' : 'Assign owner'} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">{isRtl ? 'غير معيّنة' : 'Unassigned'}</SelectItem>
                          {assignmentOptions.map((member) => (
                            <SelectItem key={member.id} value={String(member.id)}>
                              {member.name || member.email}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : selectedData?.conversation?.assignedTo == null ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs px-2"
                        disabled={!currentUser?.id || assignMutation.isPending}
                        onClick={() => assignMutation.mutate({
                          conversationId: selectedConvId!,
                          assignedTo: currentUser!.id,
                          reason: 'Support staff claimed conversation',
                        })}
                      >
                        <UserPlus className="h-3 w-3 me-1" />
                        {isRtl ? 'تعيين لي' : 'Assign to me'}
                      </Button>
                    ) : selectedData?.conversation?.assignedTo === currentUser?.id ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs px-2"
                        disabled={assignMutation.isPending}
                        onClick={() => assignMutation.mutate({
                          conversationId: selectedConvId!,
                          assignedTo: null,
                          reason: 'Support staff released conversation',
                        })}
                      >
                        {isRtl ? 'إلغاء تعييني' : 'Unassign me'}
                      </Button>
                    ) : (
                      <Badge variant="outline" className="h-7 text-xs">
                        <User className="h-3 w-3 me-1" />
                        {assigneeById.get(selectedData?.conversation?.assignedTo) || `#${selectedData?.conversation?.assignedTo}`}
                      </Badge>
                    )}
                    {selectedData?.conversation?.status === "open" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs px-2 text-emerald-600 border-emerald-300 hover:bg-emerald-50"
                        title={isRtl ? 'إغلاق المحادثة مع حفظ حالة الرد الآلي الحالية' : 'Close the conversation and keep the current AI state'}
                        onClick={() => closeMutation.mutate({ conversationId: selectedConvId! })}
                        disabled={closeMutation.isPending}
                      >
                        <Check className="h-3 w-3 me-1" /> {isRtl ? 'تم الحل' : 'Resolved'}
                      </Button>
                    ) : selectedData?.conversation?.status === "closed" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs px-2 text-green-600"
                        onClick={() => reopenMutation.mutate({ conversationId: selectedConvId! })}
                        disabled={reopenMutation.isPending}
                      >
                        <PlayCircle className="h-3 w-3 me-1" />
                        {t('admin.support.reopen') || 'Reopen'}
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>

                {selectedData?.conversation && <SupportAiControls
                  key={`${currentUser?.id}:${selectedData.conversation.id}:${selectedData.conversation.aiStateVersion}`}
                  conversation={selectedData.conversation}
                  canManage={isAdmin || !!(adminCheck?.staffRoles as string[] | undefined)?.includes('support')}
                  isRtl={isRtl}
                  actorName={selectedData.conversation.aiChangedById === currentUser?.id
                    ? currentUser?.name ?? undefined : assigneeById.get(selectedData.conversation.aiChangedById ?? -1)}
                  onChanged={() => { void refetchConvs(); void refetchMessages(); void changesQuery.refetch(); }}
                />}

                {/* Messages */}
                <CardContent
                  ref={messagesContainerRef}
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 space-y-3"
                  onScroll={handleMessagesScroll}
                >
                  {loadingMessages ? (
                    <div className="flex items-center justify-center py-10">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : allMessagesForDisplay.length === 0 ? (
                    <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                      {isRtl ? 'لا توجد رسائل بعد' : 'No messages yet'}
                    </div>
                  ) : (
                    <>
                      {hasOlderMessages && (
                        <div className={`flex py-2 ${messagesForDisplay.length === 0 ? "min-h-[180px] items-center justify-center" : "justify-center"}`}>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={loadingOlderMessages}
                            onClick={() => void fetchOlderMessages()}
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            aria-label={isRtl ? 'عرض الرسائل السابقة' : 'Show previous messages'}
                          >
                            {loadingOlderMessages && <Loader2 className="h-4 w-4 animate-spin" />}
                            {isRtl ? 'عرض الرسائل السابقة' : 'Show previous messages'}
                          </Button>
                        </div>
                      )}

                      {messagesForDisplay.map((msg, idx, arr) => {
                      const isClient = msg.senderType === "client";
                      const isBot = msg.senderType === "bot";
                      const isDeleted = !!(msg as any).deletedAt;
                      const isEdited = !!(msg as any).editedAt;
                      const replyTargetMessage = (msg as any).replyToMessageId ? messageMap.get((msg as any).replyToMessageId) : undefined;
                      const canEdit = !isClient && !isBot && !isDeleted;
                      const canDelete = !isDeleted;
                      const deletionAudit = deletionAuditByMessageId.get(msg.id);
                      const canCopy = !isDeleted && !!msg.content;
                      const canReply = !isDeleted;
                      // Date separator logic
                      const currentDate = new Date(msg.createdAt).toDateString();
                      const prevDate = idx > 0 ? new Date(arr[idx - 1].createdAt).toDateString() : null;
                      const showDateSeparator = idx === 0 || currentDate !== prevDate;
                      const previousMessage = idx > 0 ? arr[idx - 1] : null;
                      const showSenderLabel = !isClient && (
                        !isBot
                        || !previousMessage
                        || previousMessage.senderType !== msg.senderType
                        || new Date(previousMessage.createdAt).toDateString() !== currentDate
                      );
                      return (
                        <div key={msg.id}>
                          {showDateSeparator && (
                            <div className="flex items-center gap-3 my-4">
                              <div className="flex-1 h-px bg-gray-200" />
                              <span className="text-xs text-gray-400 font-medium px-2">{getDateLabel(msg.createdAt)}</span>
                              <div className="flex-1 h-px bg-gray-200" />
                            </div>
                          )}
                        <div
                          className={`group flex ${isClient ? "justify-start" : isBot ? "justify-start" : "justify-end"}`}
                          onTouchStart={(event) => {
                            if ((event.target as HTMLElement).closest('[data-support-message-text]')) return;
                            if (!canEdit && !canDelete && !canCopy && !canReply) return;
                            longPressTimer.current = setTimeout(() => setActiveMenuMsgId(msg.id), 500);
                          }}
                          onTouchEnd={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
                          onTouchMove={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
                        >
                          {/* Desktop hover actions — left side for own messages */}
                          {(canEdit || canDelete || canCopy || canReply) && !isDeleted && (
                            <div className="hidden lg:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity me-1 self-center">
                              {canReply && (
                                <button
                                  className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600"
                                  onClick={() => startReply(msg.id)}
                                  title={isRtl ? 'رد' : 'Reply'}
                                >
                                  <Reply className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canCopy && (
                                <button
                                  className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600"
                                  onClick={() => void copyMessage(msg.content)}
                                  title={isRtl ? 'نسخ' : 'Copy'}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canEdit && (
                              <button
                                className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600"
                                onClick={() => { setEditingMsgId(msg.id); setEditContent(msg.content); setActiveMenuMsgId(null); }}
                                title={isRtl ? 'تعديل' : 'Edit'}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              )}
                              {canDelete && (
                              <button
                                className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-500"
                                onClick={() => openDeleteDialog(msg.id)}
                                title={isRtl ? 'حذف' : 'Delete'}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              )}
                            </div>
                          )}
                          <div
                            className={`max-w-[75%] rounded-2xl px-4 py-2.5 relative ${
                              isDeleted
                                ? "bg-gray-50 border border-dashed border-gray-200 text-gray-400 italic"
                                : isClient
                                ? "bg-gray-100 text-gray-900 rounded-bl-md"
                                : isBot
                                ? "bg-amber-50 border border-amber-200 text-gray-900 rounded-bl-md"
                                : "bg-emerald-600 text-white rounded-br-md"
                            }`}
                          >
                            {isDeleted ? (
                              <div>
                                <p className="text-sm">{isRtl ? 'تم حذف هذه الرسالة' : 'This message was deleted'}</p>
                                {deletionAudit && (
                                  <p className="mt-1 text-[11px] not-italic text-gray-400">
                                    {deletionAudit.actorType === 'admin'
                                      ? `${isRtl ? 'المشرف' : 'Admin'} #${deletionAudit.deletedByAdminId ?? deletionAudit.deletedByUserId}`
                                      : deletionAudit.actorType === 'support'
                                        ? `${isRtl ? 'الدعم' : 'Support'} #${deletionAudit.deletedByUserId}`
                                        : (isRtl ? 'حذفها العميل' : 'Deleted by client')}
                                    {' · '}{deletionAudit.reasonCategory.replaceAll('_', ' ')}
                                    {' · '}{new Date(deletionAudit.createdAt).toLocaleString(isRtl ? 'ar-JO' : 'en-US')}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <>
                            {replyTargetMessage && (
                              <button
                                type="button"
                                onClick={() => startReply(replyTargetMessage.id)}
                                className={`mb-2 block w-full rounded-xl border px-3 py-2 text-start text-xs ${
                                  isClient ? 'border-gray-200 bg-white text-gray-500' : 'border-white/15 bg-white/10 text-emerald-100'
                                }`}
                              >
                                <span className="mb-1 block font-semibold">
                                  {replyTargetMessage.senderType === 'client'
                                    ? (isRtl ? 'العميل' : 'Client')
                                    : replyTargetMessage.senderType === 'bot'
                                      ? (isRtl ? 'المساعد الذكي' : 'AI Assistant')
                                      : replyTargetMessage.senderType === 'admin'
                                        ? t('admin.support.admin')
                                        : t('admin.support.support')}
                                </span>
                                <span className="line-clamp-2 break-words">{formatReplyPreview(replyTargetMessage)}</span>
                              </button>
                            )}
                            {showSenderLabel && (
                              <p
                                className={`text-xs font-semibold mb-1 ${
                                  isBot ? "text-amber-600" : isClient ? "text-emerald-600" : "text-emerald-200"
                                }`}
                              >
                                {isBot
                                  ? (isRtl ? '🤖 المساعد الذكي' : '🤖 AI Assistant')
                                  : msg.senderType === "admin" ? t('admin.support.admin') : t('admin.support.support')}
                              </p>
                            )}
                            {editingMsgId === msg.id ? (
                              <div className="space-y-2">
                                <textarea
                                  value={editContent}
                                  onChange={(e) => setEditContent(e.target.value)}
                                  className="w-full text-sm border rounded-lg px-2 py-1.5 text-gray-900 resize-none focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                  rows={2}
                                  maxLength={5000}
                                  autoFocus
                                />
                                <div className="flex gap-1 justify-end">
                                  <button
                                    onClick={() => { setEditingMsgId(null); setEditContent(""); }}
                                    className="p-1 rounded hover:bg-white/20 text-emerald-200"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => editMessageMutation.mutate({ messageId: msg.id, content: editContent.trim() })}
                                    disabled={!editContent.trim() || editMessageMutation.isPending}
                                    className="p-1 rounded hover:bg-white/20 text-emerald-200 disabled:opacity-50"
                                  >
                                    {editMessageMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <p
                                data-support-message-text
                                className="cursor-text select-text text-sm whitespace-pre-wrap break-words"
                                style={{ WebkitUserSelect: 'text', userSelect: 'text' }}
                              >
                                <SupportMessageContent content={msg.content} />
                              </p>
                            )}
                            {msg.attachmentUrl && (msg as any).attachmentType === 'voice' ? (
                              <div className="mt-1">
                                <AudioPlayer src={msg.attachmentUrl} duration={(msg as any).attachmentDuration} isOwn={!isClient} />
                              </div>
                            ) : msg.attachmentUrl && ((msg as any).attachmentType === 'video' || getSupportMediaKind({ name: msg.attachmentName, url: msg.attachmentUrl }) === "video") ? (
                              <div className="mt-2 overflow-hidden rounded-xl border border-white/15 bg-black/5">
                                <video
                                  src={msg.attachmentUrl}
                                  controls
                                  preload="metadata"
                                  className="max-h-72 w-full bg-black object-contain"
                                />
                                <a
                                  href={msg.attachmentUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`flex items-center gap-1 px-2 py-1.5 text-xs underline ${isClient ? 'text-emerald-600' : 'text-emerald-100'}`}
                                >
                                  <Video className="h-3 w-3" />
                                  {(msg.attachmentName && msg.attachmentName !== 'attachment_name') ? msg.attachmentName : (isRtl ? 'فيديو' : 'Video')}
                                </a>
                              </div>
                            ) : msg.attachmentUrl && msg.attachmentUrl.startsWith('http') ? (
                              <a href={msg.attachmentUrl} target="_blank" rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1 text-xs mt-1 underline ${isClient ? 'text-emerald-600' : 'text-emerald-200'}`}>
                                <FileIcon className="w-3 h-3" />
                                {(msg.attachmentName && msg.attachmentName !== 'attachment_name') ? msg.attachmentName : 'Attachment'}
                              </a>
                            ) : null}
                            <div className={`flex items-center gap-1 mt-1 ${isClient ? "text-gray-400" : "text-emerald-200"}`}>
                              {isEdited && <span className="text-[10px] italic">{isRtl ? 'معدّل' : 'edited'}</span>}
                              <p className="text-xs">
                                {(() => {
                                  const d = new Date(msg.createdAt);
                                  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                                })()}
                              </p>
                              {(canCopy || canDelete) && (
                                <div className="ms-auto flex items-center gap-1 lg:hidden">
                                  {canCopy && (
                                    <button
                                      type="button"
                                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${
                                        isClient ? 'text-gray-500 hover:bg-gray-200' : 'text-emerald-100 hover:bg-white/15'
                                      }`}
                                      onClick={() => void copyMessage(msg.content)}
                                      aria-label={isRtl ? 'نسخ الرسالة' : 'Copy message'}
                                      title={isRtl ? 'نسخ الرسالة' : 'Copy message'}
                                    >
                                      <Copy className="h-4 w-4" />
                                    </button>
                                  )}
                                  {canDelete && (
                                    <button
                                      type="button"
                                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${
                                        isClient ? 'text-red-600 hover:bg-red-100' : 'text-red-100 hover:bg-white/15 hover:text-white'
                                      }`}
                                      onClick={() => openDeleteDialog(msg.id)}
                                      aria-label={isRtl ? 'حذف الرسالة' : 'Delete message'}
                                      title={isRtl ? 'حذف الرسالة' : 'Delete message'}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                              </>
                            )}
                          </div>

                          {/* Mobile long-press action menu */}
                          {activeMenuMsgId === msg.id && (canEdit || canDelete || canCopy || canReply) && (
                            <>
                              <div className="fixed inset-0 z-40" onClick={() => setActiveMenuMsgId(null)} />
                              <div className="absolute z-50 bg-white border rounded-lg shadow-lg py-1 min-w-[120px]"
                                style={{ marginTop: '-8px' }}>
                                {canReply && (
                                  <button
                                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                                    onClick={() => startReply(msg.id)}
                                  >
                                    <Reply className="h-3.5 w-3.5" /> {isRtl ? 'رد' : 'Reply'}
                                  </button>
                                )}
                                {canCopy && (
                                  <button
                                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                                    onClick={() => { void copyMessage(msg.content); setActiveMenuMsgId(null); }}
                                  >
                                    <Copy className="h-3.5 w-3.5" /> {isRtl ? 'نسخ' : 'Copy'}
                                  </button>
                                )}
                                {canEdit && (
                                  <button
                                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                                    onClick={() => { setEditingMsgId(msg.id); setEditContent(msg.content); setActiveMenuMsgId(null); }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" /> {isRtl ? 'تعديل' : 'Edit'}
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                                    onClick={() => openDeleteDialog(msg.id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" /> {isRtl ? 'حذف' : 'Delete'}
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                        </div>
                      );
                      })}
                    </>
                  )}
                  <div ref={messagesEndRef} />
                </CardContent>

                {/* Reply input */}
                {selectedData?.conversation?.status === "open" && (
                  <div className="max-h-[45dvh] shrink-0 overflow-y-auto overscroll-contain border-t bg-white p-3 dark:bg-slate-950">
                    {replyTarget && (
                      <div className="mb-2 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
                        <Reply className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-emerald-700">
                            {isRtl ? 'الرد على' : 'Replying to'} {replyTarget.senderType === 'client'
                              ? (isRtl ? 'العميل' : 'client')
                              : replyTarget.senderType === 'bot'
                                ? (isRtl ? 'المساعد الذكي' : 'AI Assistant')
                            : replyTarget.senderType === 'admin'
                                  ? t('admin.support.admin')
                                  : t('admin.support.support')}
                          </p>
                          <p className="truncate text-xs text-emerald-800">{formatReplyPreview(replyTarget)}</p>
                        </div>
                        <button type="button" onClick={() => setReplyToMessageId(null)} className="text-emerald-600 hover:text-emerald-800">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                    {attachment && (
                      <div className="flex items-center gap-2 mb-2 bg-emerald-50 rounded-lg px-3 py-2 text-sm">
                        {attachment.kind === "video" ? <Video className="w-4 h-4 text-emerald-500" /> : <FileIcon className="w-4 h-4 text-emerald-500" />}
                        <span className="min-w-0 flex-1 truncate">
                          {attachment.name}
                          <span className="ms-2 text-xs text-emerald-700">
                            {formatSupportFileSize(attachment.size)}
                            {attachment.kind === "video" && typeof attachment.duration === "number" ? ` · ${Math.round(attachment.duration)}s` : ""}
                          </span>
                        </span>
                        <button onClick={() => setAttachment(null)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
                      </div>
                    )}
                    <div className="mb-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700">
                      <Video className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {isRtl
                          ? 'يمكن إرفاق صورة أو فيديو قصير، ويجب أن يكون الفيديو أقل من دقيقة واحدة.'
                          : 'Attach an image or short video. Videos must be under one minute.'}
                      </span>
                    </div>
                    {/* Action buttons row */}
                    <div className="flex items-center gap-1 mb-2">
                      <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileSelect}
                        accept="image/*,video/*,.pdf,.doc,.docx,.txt" />
                      <Button variant="ghost" size="icon" className="rounded-lg h-8 w-8 shrink-0"
                        onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                        <Paperclip className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1 rounded-lg h-8 shrink-0 text-amber-800 bg-amber-50 hover:bg-amber-100"
                        onClick={() => suggestReplyMutation.mutate({ conversationId: selectedConvId! })}
                        disabled={suggestReplyMutation.isPending || !latestClientMessage || !!reply || replyMutation.isPending}
                        title={isRtl ? 'اقتراح رد بالذكاء الاصطناعي' : 'AI Suggest Reply'}
                      >
                        {suggestReplyMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        {isRtl ? 'مسودة ذكية' : 'Draft reply'}
                      </Button>
                      <VoiceRecorder
                        onRecordingComplete={handleVoiceRecording}
                        disabled={uploading || replyMutation.isPending}
                      />
                    </div>
                    <p className="mb-1 text-xs text-muted-foreground">
                      {isRtl
                        ? 'لإرسال البريد فوراً، ابدأ الرد بكلمة «عاجل:». روابط Zoom وGoogle Meet وTeams تُرسل فوراً تلقائياً.'
                        : 'Start with “Urgent:” to email immediately. Zoom, Google Meet and Teams links qualify automatically.'}
                    </p>
                    <div className="flex items-end gap-2">
                      <div className="flex-1 relative">
                        <textarea
                          value={reply}
                          onChange={(e) => { if (e.target.value.length <= 5000) updateReplyDraft(e.target.value); }}
                          onKeyDown={handleKeyDown}
                          placeholder={t('admin.support.replyPlaceholder')}
                          maxLength={5000}
                          rows={2}
                          className="w-full resize-none border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 max-h-32"
                          style={{ minHeight: "60px" }}
                        />
                        {reply.length > 4500 && (
                          <span className={`absolute bottom-0.5 right-2 text-[10px] tabular-nums ${
                            reply.length >= 5000 ? 'text-red-500 font-semibold' : 'text-gray-400'
                          }`}>
                            {reply.length}/5000
                          </span>
                        )}
                      </div>
                      <Button
                        onClick={handleSendReply}
                        disabled={replyMutation.isPending || uploading || (!reply.trim() && !attachment)}
                        size="icon"
                        className="rounded-xl h-[42px] w-[42px] shrink-0"
                      >
                        {(replyMutation.isPending || uploading) ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      </div>

      <AdminClientProfileSheet
        userId={profileUserId}
        open={!!profileUserId}
        onOpenChange={(open) => {
          if (!open) setProfileUserId(null);
        }}
        onOpenLexai={(caseId) => {
          setProfileUserId(null);
          setLocation(caseId ? `/admin/lexai?caseId=${caseId}` : "/admin/lexai");
        }}
        onOpenSupport={(conversationId) => {
          setProfileUserId(null);
          if (conversationId) {
            handleConversationSelect(conversationId);
            return;
          }
          if (selectedConvId) handleConversationSelect(selectedConvId);
        }}
      />

      <Dialog open={deleteTargetId !== null} onOpenChange={(open) => { if (!open && !deleteMessageMutation.isPending) setDeleteTargetId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isRtl ? 'حذف رسالة' : 'Delete message'}</DialogTitle>
            <DialogDescription>
              {isRtl
                ? 'سيتم حذف المحتوى والمرفق نهائياً، وسيبقى سجل يوضح من حذف الرسالة والسبب.'
                : 'The content and attachment will be permanently removed. An audit record will retain who deleted it and why.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{isRtl ? 'سبب الحذف' : 'Deletion reason'}</label>
              <Select value={deleteReasonCategory} onValueChange={setDeleteReasonCategory}>
                <SelectTrigger><SelectValue placeholder={isRtl ? 'اختر السبب' : 'Select a reason'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sensitive_information">{isRtl ? 'معلومات شخصية أو حساسة' : 'Personal or sensitive information'}</SelectItem>
                  <SelectItem value="abusive_content">{isRtl ? 'محتوى مسيء' : 'Abusive content'}</SelectItem>
                  <SelectItem value="accidental_message">{isRtl ? 'رسالة أرسلت بالخطأ' : 'Accidental message'}</SelectItem>
                  <SelectItem value="duplicate_spam">{isRtl ? 'مكرر أو مزعج' : 'Duplicate or spam'}</SelectItem>
                  <SelectItem value="other">{isRtl ? 'سبب آخر' : 'Other'}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{isRtl ? 'ملاحظات (اختياري)' : 'Notes (optional)'}</label>
              <Textarea value={deleteReasonDetails} onChange={(event) => setDeleteReasonDetails(event.target.value)} maxLength={500} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTargetId(null)} disabled={deleteMessageMutation.isPending}>
              {isRtl ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              variant="destructive"
              disabled={!deleteReasonCategory || deleteMessageMutation.isPending}
              onClick={() => deleteTargetId && deleteMessageMutation.mutate({
                messageId: deleteTargetId,
                reasonCategory: deleteReasonCategory as 'sensitive_information' | 'abusive_content' | 'accidental_message' | 'duplicate_spam' | 'other',
                reasonDetails: deleteReasonDetails.trim() || undefined,
              })}
            >
              {deleteMessageMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {isRtl ? 'حذف نهائي' : 'Delete permanently'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={newChatOpen}
        onOpenChange={(open) => {
          setNewChatOpen(open);
          if (!open) {
            setNewChatSearch("");
            setNewChatDebounced("");
            setNewChatUserId(null);
            setNewChatMessage("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isRtl ? 'بدء محادثة مع طالب' : 'Start a conversation with a student'}</DialogTitle>
            <DialogDescription>
              {isRtl
                ? 'ابحث عن الطالب بالاسم أو البريد أو الهاتف، ثم اختره واكتب أول رسالة ليصل التنبيه للعميل.'
                : 'Search for the student by name, email, or phone, then pick them and write the first message so the client is notified.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                autoFocus
                placeholder={isRtl ? 'البحث عن طالب...' : 'Search students...'}
                value={newChatSearch}
                onChange={(e) => {
                  setNewChatSearch(e.target.value);
                  setNewChatUserId(null);
                }}
                className="pl-9 h-9 text-sm"
              />
            </div>

            <div className="max-h-56 overflow-y-auto rounded-md border">
              {newChatDebounced.length < 2 ? (
                <p className="text-xs text-muted-foreground p-3">
                  {isRtl ? 'اكتب حرفين على الأقل للبحث' : 'Type at least 2 characters to search.'}
                </p>
              ) : newChatSearching ? (
                <p className="text-xs text-muted-foreground p-3 flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {isRtl ? 'جاري البحث...' : 'Searching...'}
                </p>
              ) : newChatSearchError ? (
                <p className="text-xs text-red-600 p-3">
                  {newChatSearchError.message || (isRtl ? 'تعذر البحث عن الطلاب' : 'Could not search students.')}
                </p>
              ) : (newChatResults?.length ?? 0) === 0 ? (
                <p className="text-xs text-muted-foreground p-3">
                  {isRtl ? 'لا توجد نتائج' : 'No matching students.'}
                </p>
              ) : (
                <ul className="divide-y">
                  {(newChatResults ?? []).map((u) => (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => setNewChatUserId(u.id)}
                        className={`w-full text-start px-3 py-2 text-sm hover:bg-gray-50 ${
                          newChatUserId === u.id ? 'bg-emerald-50' : ''
                        }`}
                      >
                        <p className="font-medium">{u.name || u.email}</p>
                        <p className="text-xs text-muted-foreground">{u.email}{u.phone ? ` · ${u.phone}` : ''}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">
                {isRtl ? 'أول رسالة' : 'First message'}
              </label>
              <Textarea
                value={newChatMessage}
                onChange={(e) => setNewChatMessage(e.target.value)}
                rows={3}
                placeholder={isRtl ? 'مرحباً... كيف يمكننا مساعدتك؟' : 'Hi! How can we help?'}
                maxLength={5000}
              />
              <p className="text-xs text-muted-foreground">
                {isRtl ? 'مطلوبة لبدء المحادثة وإرسال إشعار للعميل.' : 'Required to start the conversation and notify the client.'}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setNewChatOpen(false)}
              disabled={startConversationMutation.isPending}
            >
              {isRtl ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!newChatUserId) {
                  toast.error(isRtl ? 'اختر الطالب أولاً' : 'Select a student first');
                  return;
                }
                if (!newChatMessageText) {
                  toast.error(isRtl ? 'اكتب أول رسالة أولاً' : 'Write the first message first');
                  return;
                }
                startConversationMutation.mutate({
                  userId: newChatUserId,
                  content: newChatMessageText,
                });
              }}
              disabled={!newChatUserId || !newChatMessageText || startConversationMutation.isPending}
            >
              {startConversationMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {isRtl ? 'بدء المحادثة' : 'Start conversation'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
