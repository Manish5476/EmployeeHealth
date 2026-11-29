import React, { useState } from "react";
import { Settings, Building, Phone, Palette, Save, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const SettingsPage: React.FC = () => {
  const [orgName, setOrgName] = useState("Family Health Organization");
  const [helpline, setHelpline] = useState("1800-123-456");
  const [instructions, setInstructions] = useState(
    "Scan in event of acute medical incident or accident to view critical blood type and allergies.",
  );
  const [primaryColor, setPrimaryColor] = useState("#042f2e");
  const [accentColor, setAccentColor] = useState("#0d9488");
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <Settings className="h-8 w-8 text-teal-600" />
          Organization & Card Styling Settings
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Configure emergency helpline contacts, custom instructions, and physical CR80 card brand
          themes.
        </p>
      </div>

      {saved && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-teal-600 flex-shrink-0" />
          <span>Organization settings and card styling updated successfully.</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6"
      >
        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 border-b pb-2">
            <Building className="h-4 w-4 text-teal-600" />
            General Identity & Helpline
          </h2>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Organization Display Name
            </label>
            <Input
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="min-h-[44px]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Emergency 24x7 Helpline Number
            </label>
            <Input
              value={helpline}
              onChange={(e) => setHelpline(e.target.value)}
              className="min-h-[44px]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Card Reverse Emergency Instructions
            </label>
            <textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 border-b pb-2">
            <Palette className="h-4 w-4 text-teal-600" />
            CR80 Physical Card Theme
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Primary Color (Card Front Background)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-10 w-16 p-1 border rounded cursor-pointer"
                />
                <span className="font-mono text-xs">{primaryColor}</span>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Accent Color (Borders & Highlights)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 w-16 p-1 border rounded cursor-pointer"
                />
                <span className="font-mono text-xs">{accentColor}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium min-h-[38px] text-xs flex items-center gap-2 rounded-lg shadow-xs"
          >
            <Save className="h-4 w-4" /> Save Organization Settings
          </Button>
        </div>
      </form>
    </div>
  );
};
