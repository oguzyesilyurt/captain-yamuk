/** Gemi içi oda kimlikleri ve adları (menü gibi hafif modüller de kullanır). */
export type RoomId = 'corridor' | 'cabin' | 'bridge' | 'mess' | 'lounge' | 'stairs' | 'deck';

export const ROOM_TITLES: Record<RoomId, string> = {
  corridor: 'Koridor',
  cabin: 'Kaptan Kabini',
  bridge: 'Köprüüstü',
  mess: 'Yemek Salonu',
  lounge: 'Dinlenme Alanı',
  stairs: 'Merdiven Holü',
  deck: 'Açık Güverte',
};

export const isRoomId = (v: string): v is RoomId => Object.prototype.hasOwnProperty.call(ROOM_TITLES, v);
