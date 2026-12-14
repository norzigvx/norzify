import React, { useEffect } from 'react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { TasteConstellation3D } from '../TasteConstellation3D';

export const TasteMapView: React.FC = () => {
  const { stats, user, coverBloomColor, refreshStats, openArtistProfile, setActiveView } = usePlayerStore();

  useEffect(() => {
    refreshStats();
  }, [user?.id]);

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
