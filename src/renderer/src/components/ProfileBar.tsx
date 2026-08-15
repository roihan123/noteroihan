import { useState } from 'react';
import { ThemeProps } from '../types';
import iconSettings from '../assets/icon-settings.png';
import statusOnline from '../assets/status-online.png';
import statusIdle from '../assets/status-idle.png';
import statusDnd from '../assets/status-dnd.png';

interface Props {
  theme: ThemeProps;
  accentColor: string;
  onOpenSettings: () => void;
}

export default function ProfileBar({ theme, accentColor, onOpenSettings }: Props) {
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [userStatus, setUserStatus] = useState('Online');

  return (
    <div className={`relative shrink-0 ${theme.bgCol2} border-t border-gray-900/40`}>
      {isProfileMenuOpen && (
        <div className="absolute bottom-16 left-2 w-56 bg-[#111214] rounded-lg shadow-2xl border border-[#1E1F22] p-2 z-50 transform origin-bottom-left transition-all duration-200 animate-in fade-in zoom-in-95">
          <div className="px-2 py-1.5 text-xs font-bold text-gray-400 uppercase tracking-wider">Noteroihan User</div>
          <div className="mt-1 space-y-1">
            {['Online', 'Idle', 'Do Not Disturb'].map(status => (
              <div 
                key={status}
                onClick={() => { setUserStatus(status); setIsProfileMenuOpen(false); }}
                className="px-2 py-1.5 text-gray-300 hover:bg-[#5865F2] hover:text-white rounded cursor-pointer transition-colors flex items-center group"
              >
                <img src={status === 'Online' ? statusOnline : status === 'Idle' ? statusIdle : statusDnd} alt={status} className="w-3 h-3 mr-2 group-hover:brightness-125" /> {status}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={`h-14 flex items-center px-2 shadow-inner group ${theme.bgCol2}`}>
        <div onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)} className="flex-1 flex items-center p-1 -ml-1 rounded hover:bg-gray-700/50 cursor-pointer transition-colors">
          <div className="relative w-8 h-8 mr-2 shrink-0">
            <div className="w-full h-full rounded-full transition-transform duration-200 group-hover:scale-105" style={{ backgroundColor: accentColor }}></div>
            <div className={`absolute -bottom-1 -right-1 w-4 h-4 border-2 border-[#232428] rounded-full ${userStatus === 'Online' ? 'bg-green-500' : userStatus === 'Idle' ? 'bg-yellow-500' : 'bg-red-500'}`}></div>
          </div>
          <div className="flex-1 flex flex-col overflow-hidden">
            <span className={`text-sm font-bold ${theme.textColor} leading-tight truncate`}>My Profile</span>
            <span className="text-[11px] text-gray-400 leading-tight">{userStatus}</span>
          </div>
        </div>
        
        <button onClick={onOpenSettings} className="w-8 h-8 rounded text-gray-400 hover:bg-gray-700/50 hover:text-gray-200 flex items-center justify-center transition-all duration-200 hover:rotate-90 shrink-0">
          <img src={iconSettings} alt="Settings" className="w-5 h-5 opacity-70" />
        </button>
      </div>
    </div>
  );
}