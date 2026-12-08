'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';

import type { TourId } from './tour-registry';

export type ContextualTour = {
  id: TourId;
  pathname: string;
  userId: number;
  sessionId: number;
  dialog: HTMLElement | null;
  loading: boolean;
  running: boolean;
  start: () => void;
};

const Registration = createContext<(tour: ContextualTour) => () => void>(() => () => {});
const AvailableTours = createContext<readonly ContextualTour[]>([]);

export function selectContextualTour(
  tours: readonly ContextualTour[],
  pathname: string | null,
  user: { idUser: number; idSession: number } | null,
) {
  if (!user) return undefined;

  const matching = tours.filter(
    (tour) => tour.pathname === pathname && tour.userId === user.idUser && tour.sessionId === user.idSession,
  );

  return matching.findLast((tour) => tour.dialog) ?? matching.at(-1);
}

export function TourContextProvider({ children }: { children: ReactNode }) {
  const [tours, setTours] = useState<ContextualTour[]>([]);

  const register = useCallback((tour: ContextualTour) => {
    setTours((current) => [...current, tour]);

    return () => setTours((current) => current.filter((candidate) => candidate !== tour));
  }, []);

  return (
    <Registration.Provider value={register}>
      <AvailableTours.Provider value={tours}>{children}</AvailableTours.Provider>
    </Registration.Provider>
  );
}

export const useRegisterContextualTour = () => useContext(Registration);
export const useAvailableTours = () => useContext(AvailableTours);
