import { useEffect } from "react";
import { useLocalStorage } from "./useLocalStorage";
import {
  setSoundsEnabled as setSoundsEnabledModule,
  setSoundsVolume as setSoundsVolumeModule,
  setAlertSoundsEnabled as setAlertSoundsEnabledModule,
} from "../utils/sounds";

export function useSounds() {
  const [soundsEnabled, setSoundsEnabled] = useLocalStorage<boolean>(
    "aeroops.soundsEnabled",
    true
  );
  const [soundsVolume, setSoundsVolume] = useLocalStorage<number>(
    "aeroops.soundsVolume",
    0.7
  );
  const [alertSoundsEnabled, setAlertSoundsEnabled] = useLocalStorage<boolean>(
    "aeroops.alertSoundsEnabled",
    true
  );

  useEffect(() => {
    setSoundsEnabledModule(soundsEnabled);
  }, [soundsEnabled]);

  useEffect(() => {
    setSoundsVolumeModule(soundsVolume);
  }, [soundsVolume]);

  useEffect(() => {
    setAlertSoundsEnabledModule(alertSoundsEnabled);
  }, [alertSoundsEnabled]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onSettingsChanged = (ev: Event) => {
      const cfg = (ev as CustomEvent)?.detail;
      if (!cfg || typeof cfg !== "object") return;
      if ("systemSounds" in cfg) setSoundsEnabled(Boolean(cfg.systemSounds));
      if ("alertSounds" in cfg) setAlertSoundsEnabled(Boolean(cfg.alertSounds));
      if ("volume" in cfg && typeof cfg.volume === "number") {
        setSoundsVolume(cfg.volume);
      }
    };
    window.addEventListener("aeroops:notifications-settings-changed", onSettingsChanged);
    return () => {
      window.removeEventListener("aeroops:notifications-settings-changed", onSettingsChanged);
    };
  }, [setSoundsEnabled, setAlertSoundsEnabled, setSoundsVolume]);

  return {
    soundsEnabled,
    setSoundsEnabled,
    soundsVolume,
    setSoundsVolume,
    alertSoundsEnabled,
    setAlertSoundsEnabled,
  };
}

export default useSounds;
