import React, { useEffect, useState } from 'react';
import { Loader2, ArrowLeft } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { TasteConstellation3D } from '../TasteConstellation3D';
import { fetchFriendDetails, FriendDetails } from '../../services/cloudService';

export const TasteMapView: React.FC = () => {
  const {
    stats,
    user,
    coverBloomColor,
    tasteMapUserId,
    refreshStats,
    openArtistProfile,
    openFriendProfile,
    setActiveView
  } = usePlayerStore();

  const isOtherUser = Boolean(tasteMapUserId && tasteMapUserId !== user?.id);
  const [otherDetails, setOtherDetails] = useState<FriendDetails | null>(null);
  const [loadingOther, setLoadingOther] = useState(false);

  useEffect(() => {
    if (!isOtherUser) {
      setOtherDetails(null);
      setLoadingOther(false);
      refreshStats();
      return;
    }
    let cancelled = false;
    setLoadingOther(true);
    setOtherDetails(null);
    fetchFriendDetails(tasteMapUserId!)
      .then((res) => {
        if (!cancelled) setOtherDetails(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingOther(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tasteMapUserId, isOtherUser, user?.id]);

  if (isOtherUser) {
    if (loadingOther) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-zinc-400 bg-[#040408]/90">
          <Loader2 className="w-7 h-7 animate-spin text-white" />
          <span className="text-xs">Загружаем карту вкуса...</span>
        </div>
      );
    }

    if (!otherDetails) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-zinc-400 bg-[#040408]/90">
          <p className="text-sm">Не удалось загрузить карту вкуса пользователя</p>
          <button
            type="button"
            onClick={() => openFriendProfile(tasteMapUserId!)}
            className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Назад к профилю
          </button>
        </div>
      );
    }

    const otherAccent = (otherDetails.profile.accent_color || '#8B5CF6').trim();
    return (
      <div className="w-full h-full overflow-hidden">
        <TasteConstellation3D
          fullScreen
          artists={otherDetails.topArtists || []}
          myArtists={stats.topArtists || []}
          accentColor={otherAccent}
          targetUser={{
            id: otherDetails.profile.id,
            displayName: otherDetails.profile.display_name,
            username: otherDetails.profile.username,
            avatarUrl: otherDetails.profile.avatar_url,
            badge: otherDetails.profile.badge,
            accentColor: otherAccent
          }}
          targetPlayedTracks={otherDetails.playedTracks}
          targetLikedTracks={otherDetails.likedTracks}
          onSelectArtist={(artist) => openArtistProfile(artist)}
          onOpenSelfProfile={() => openFriendProfile(otherDetails.profile.id)}
          onBack={() => openFriendProfile(otherDetails.profile.id)}
        />
      </div>
    );
  }

  const accent =
    (coverBloomColor && coverBloomColor.toLowerCase() !== '#ffffff' ? coverBloomColor : null) ||
    (user?.accentColor && user.accentColor.toLowerCase() !== '#ffffff' ? user.accentColor : null) ||
    '#8B5CF6';

  return (
    <div className="w-full h-full overflow-hidden">
      <TasteConstellation3D
        fullScreen
        artists={stats.topArtists || []}
        accentColor={accent}
        onSelectArtist={(artist) => openArtistProfile(artist)}
        onOpenSelfProfile={() => setActiveView('profile')}
      />
    </div>
  );
};
