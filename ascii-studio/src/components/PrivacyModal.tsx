import React from "react";
import { ShieldCheck, Trash2, X } from "lucide-react";

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
  onClearSettings: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({
  open,
  onClose,
  onClearSettings
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#121212] border border-[#262626] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#f2f2f2]" />
            <h2 className="text-base font-semibold text-[#f2f2f2]">Privacy & Local Processing</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#1a1a1a] text-[#9a9a9a] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="space-y-2.5 text-xs text-[#a3a3a3] leading-relaxed">
          <li>All photos, videos, and exports are processed 100% locally in your browser.</li>
          <li>Nothing is ever uploaded to a server or stored remotely.</li>
          <li>Camera access is requested only when you tap Camera, and frames are never recorded or retained.</li>
          <li>Your theme and editor preferences are saved locally on this device only.</li>
        </ul>

        <div className="pt-2 border-t border-[#1e1e1e] flex items-center justify-between">
          <button
            type="button"
            onClick={onClearSettings}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-medium text-[#e5e5e5] hover:bg-[#242424] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear saved settings</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-[#f2f2f2] text-[#0a0a0a] text-xs font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
