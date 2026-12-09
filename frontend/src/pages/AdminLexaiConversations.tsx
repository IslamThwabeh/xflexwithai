import DashboardLayout from "@/components/DashboardLayout";
import LexaiAnalysisMessage from '@/components/LexaiAnalysisMessage';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { groupLexaiMessagesByDay } from "@/lib/lexaiMessages";
import { trpc } from "@/lib/trpc";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { MessageSquare, User, ArrowLeft, Trash2, RefreshCw, ImageIcon, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function formatSafeDate(
  value: string | number | Date | null | undefined,
  pattern: string,
  fallback = "-"
) {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return format(date, pattern);
}

export default function AdminLexaiConversations() {
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [expandedMessageDays, setExpandedMessageDays] = useState<Record<string, boolean>>({});
  const utils = trpc.useUtils();
  const { t, language } = useLanguage();
  const isRtl = language === 'ar';
  const locale = isRtl ? "ar-EG" : "en-US";

  // Get all users with conversations
  const { data: conversationUsers, isLoading: loadingUsers } = trpc.lexaiAdmin.conversationUsers.useQuery();
  
  // Get messages for selected user
  const { data: userMessages, isLoading: loadingMessages } = trpc.lexaiAdmin.userMessages.useQuery(
    { userId: selectedUserId!, limit: 200 },
    { enabled: !!selectedUserId }
  );

  // Delete user messages mutation
  const deleteMessagesMutation = trpc.lexaiAdmin.deleteUserMessages.useMutation({
    onSuccess: () => {
      toast.success(isRtl ? 'تم حذف سجل المحادثة بنجاح' : 'Chat history deleted successfully');
      utils.lexaiAdmin.conversationUsers.invalidate();
      utils.lexaiAdmin.userMessages.invalidate();
      setSelectedUserId(null);
    },
    onError: (error) => {
      toast.error(isRtl ? `فشل الحذف: ${error.message}` : `Failed to delete: ${error.message}`);
    },
  });

  const handleDeleteUserMessages = (userId: number) => {
    deleteMessagesMutation.mutate({ userId });
  };

  const selectedUser = conversationUsers?.find(u => u.userId === selectedUserId);
  const sortedUserMessages = useMemo(
    () => [...(userMessages ?? [])].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [userMessages],
  );
  const messageDayGroups = useMemo(
    () => groupLexaiMessagesByDay(sortedUserMessages, locale),
    [locale, sortedUserMessages],
  );

  useEffect(() => {
    const latestDay = messageDayGroups.at(-1)?.key;
    if (!latestDay) {
      setExpandedMessageDays({});
      return;
    }

    setExpandedMessageDays((current) => {
      if (current[latestDay]) return current;
      return { ...current, [latestDay]: true };
    });
  }, [messageDayGroups]);

  if (selectedUserId && selectedUser) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          {/* Header with back button */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => setSelectedUserId(null)}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                {t('admin.lexai.backToUsers')}
              </Button>
              <div>
                <h1 className="text-2xl font-bold">{selectedUser.userName || (isRtl ? 'مستخدم غير معروف' : 'Unknown User')}</h1>
                <p className="text-sm text-muted-foreground">{selectedUser.userEmail}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => utils.lexaiAdmin.userMessages.invalidate()}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                {t('admin.lexai.refresh')}
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    <Trash2 className="h-4 w-4 mr-2" />
                    {t('admin.lexai.deleteAll')}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t('admin.lexai.deleteHistory')}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('admin.lexai.deleteConfirm')} {selectedUser.userName || selectedUser.userEmail}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('admin.lexai.cancelDelete')}</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => handleDeleteUserMessages(selectedUserId)}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {t('admin.lexai.confirmDelete')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>

          {/* Messages */}
          <Card className="border-emerald-100/70 bg-white/95 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" />
                {t('admin.lexai.convoHistory')}
              </CardTitle>
              <CardDescription>
                {userMessages?.length ?? 0} {t('admin.lexai.messagesCount')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingMessages ? (
                <div className="text-center py-8 text-muted-foreground">{t('admin.lexai.loadingMessages')}</div>
              ) : !userMessages || userMessages.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">{t('admin.lexai.noMessages')}</div>
              ) : (
                <ScrollArea className="h-[600px] pr-4">
                  <div className="space-y-4">
                    {messageDayGroups.map((group, groupIndex) => {
                      const isExpanded = expandedMessageDays[group.key] ?? groupIndex === messageDayGroups.length - 1;
                      return (
                        <div key={group.key} className="space-y-4">
                          <button
                            type="button"
                            onClick={() => setExpandedMessageDays((current) => ({ ...current, [group.key]: !isExpanded }))}
                            className="mx-auto flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm transition hover:border-emerald-200 hover:text-emerald-700"
                          >
                            {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            <span>{group.label}</span>
                            <span className="text-slate-400">({group.messages.length})</span>
                          </button>

                          {isExpanded && group.messages.map((message) => (
                            <div
                              key={message.id}
                              className={`p-4 rounded-lg ${
                                message.role === "user"
                                  ? "bg-emerald-50 dark:bg-emerald-950/30 border-l-4 border-emerald-500"
                                  : "bg-[#faf7f2] dark:bg-slate-900/60 border-l-4 border-amber-200 dark:border-amber-900/50"
                              }`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  <Badge variant={message.role === "user" ? "default" : "secondary"}>
                                    {message.role === "user" ? "User" : "LexAI"}
                                  </Badge>
                                  {message.analysisType && (
                                    <Badge variant="outline">{message.analysisType}</Badge>
                                  )}
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  {formatSafeDate(message.createdAt, "MMM d, yyyy HH:mm:ss", "Unknown date")}
                                </span>
                              </div>

                              {message.imageUrl && (
                                <div className="mb-2">
                                  <a href={message.imageUrl} target="_blank" rel="noopener noreferrer">
                                    <img
                                      src={message.imageUrl}
                                      alt="Chart"
                                      className="h-[90px] w-[120px] rounded border object-cover cursor-pointer hover:opacity-80 transition-opacity"
                                    />
                                  </a>
                                </div>
                              )}

                              <div className="whitespace-pre-wrap text-sm">
                                {message.role==='assistant'?<LexaiAnalysisMessage resultJson={message.analysisResult} text={message.content} language={language}/>:message.content}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">{t('admin.lexai.conversations')}</h1>
            <p className="text-muted-foreground">{t('admin.lexai.convoSubtitle')}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => utils.lexaiAdmin.conversationUsers.invalidate()}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            {t('admin.lexai.refresh')}
          </Button>
        </div>

        {/* Users with conversations */}
        <Card className="border-emerald-100/70 bg-white/95 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              {t('admin.lexai.usersWithConvo')}
            </CardTitle>
            <CardDescription>
              {t('admin.lexai.clickToView')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingUsers ? (
              <div className="text-center py-8 text-muted-foreground">{t('admin.loading')}</div>
            ) : !conversationUsers || conversationUsers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">{t('admin.lexai.noConvos')}</div>
            ) : (
              <div className="space-y-2">
                {conversationUsers.map((user) => (
                  <div
                    key={user.userId}
                    className="flex items-center justify-between rounded-lg border border-emerald-100/70 p-4 transition-colors hover:bg-emerald-50/60 dark:border-white/10 dark:hover:bg-emerald-950/20 cursor-pointer"
                    onClick={() => setSelectedUserId(user.userId)}
                  >
                    <div className="flex items-center gap-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <User className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-medium">{user.userName || (isRtl ? 'مستخدم غير معروف' : 'Unknown User')}</p>
                        <p className="text-sm text-muted-foreground">{user.userEmail || (isRtl ? `معرّف المستخدم: ${user.userId}` : `User ID: ${user.userId}`)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm font-medium">{Number(user.messageCount)} {t('admin.lexai.messagesCount')}</p>
                        <p className="text-xs text-muted-foreground">
                          {t('admin.lexai.lastMessage')} {formatSafeDate(user.lastMessageAt, "MMM d, HH:mm")}
                        </p>
                      </div>
                      <MessageSquare className="h-5 w-5 text-muted-foreground" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
