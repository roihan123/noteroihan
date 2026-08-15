import { useState, useEffect } from 'react';
import { Server, Channel } from './types';
import ServerSidebar from './components/ServerSidebar';
import ChannelSidebar from './components/ChannelSidebar';
import NoteArea from './components/NoteArea';

export default function App() {
  const [activeServer, setActiveServer] = useState<Server | null>(null);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [appFontSize, setAppFontSize] = useState(() => localStorage.getItem('appFontSize') || '16px');
  const [accentColor, setAccentColor] = useState(() => localStorage.getItem('accentColor') || '#5865F2');
  const [appTheme, setAppTheme] = useState(() => localStorage.getItem('appTheme') || 'dark');

  useEffect(() => {
    localStorage.setItem('appFontSize', appFontSize);
    localStorage.setItem('accentColor', accentColor);
    localStorage.setItem('appTheme', appTheme);
  }, [appFontSize, accentColor, appTheme]);

  const getThemeClasses = () => {
    if (appTheme === 'black') return { bgCol1: 'bg-black', bgCol2: 'bg-[#0a0a0a]', bgCol3: 'bg-black', textColor: 'text-gray-300' };
    if (appTheme === 'light') return { bgCol1: 'bg-gray-300', bgCol2: 'bg-gray-200', bgCol3: 'bg-white', textColor: 'text-gray-900' };
    return { bgCol1: 'bg-[#1E1F22]', bgCol2: 'bg-[#2B2D31]', bgCol3: 'bg-[#313338]', textColor: 'text-gray-100' };
  };
  const theme = getThemeClasses();

  const handleServerSelect = (server: Server) => {
    if (activeServer?.id !== server.id) {
      setActiveServer(server);
      setActiveChannel(null); // Instantly clears out the channel when server changes!
    }
  };

  return (
    <div className={`flex h-screen font-sans relative ${theme.textColor}`} style={{ fontSize: appFontSize }}>
      
      {/* 1. SERVER SIDEBAR */}
      <ServerSidebar 
        theme={theme} 
        activeServerId={activeServer?.id} 
        onSelectServer={handleServerSelect} 
      />

      {/* 2. CHANNEL SIDEBAR */}
      {activeServer ? (
        <ChannelSidebar 
          key={activeServer.id} // MAGIC TRICK: Forces fresh mount when server changes
          theme={theme}
          activeServer={activeServer}
          activeChannelId={activeChannel?.id}
          onSelectChannel={setActiveChannel}
          accentColor={accentColor}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
      ) : (
        <div className={`w-60 border-r border-gray-800 h-screen ${theme.bgCol2}`} />
      )}

      {/* 3. NOTES AREA */}
      {activeChannel ? (
        <NoteArea 
          key={activeChannel.id} // MAGIC TRICK: Forces fresh mount when channel changes
          theme={theme}
          activeChannel={activeChannel}
          accentColor={accentColor}
        />
      ) : (
        <div className={`flex-1 flex flex-col items-center justify-center ${theme.bgCol3}`}>
          <div className="text-gray-500 font-bold">No channel selected. Please select or create one to start noting!</div>
        </div>
      )}

      {/* SETTINGS OVERLAY */}
      {isSettingsOpen && (
        <div className="absolute inset-0 bg-[#313338] z-50 flex">
          <div className="w-1/3 bg-[#2B2D31] flex flex-col items-end py-10 pr-6">
            <h3 className="text-gray-400 font-bold text-xs uppercase mb-2 mr-10">User Settings</h3>
            <div className="bg-gray-700/50 text-gray-200 px-3 py-1.5 rounded cursor-pointer mr-2">Appearance</div>
          </div>
          <div className="flex-1 py-10 pl-10 pr-40 relative">
            <h2 className="text-white text-xl font-bold mb-6">Appearance</h2>
            <button onClick={() => setIsSettingsOpen(false)} className="absolute top-10 right-10 w-8 h-8 border-2 border-gray-400 rounded-full text-gray-400 hover:bg-gray-400 hover:text-[#313338] flex items-center justify-center font-bold transition-colors">X</button>

            <div className="mb-8 border-b border-gray-700 pb-8">
              <h3 className="text-gray-300 font-bold mb-2">Chat Font Size</h3>
              <select value={appFontSize} onChange={(e) => setAppFontSize(e.target.value)} className="bg-[#1E1F22] text-gray-200 p-2 rounded outline-none border border-gray-900 w-64">
                <option value="12px">Small (12px)</option>
                <option value="16px">Medium / Default (16px)</option>
                <option value="20px">Large (20px)</option>
                <option value="24px">Extra Large (24px)</option>
              </select>
            </div>

            <div className="mb-8 border-b border-gray-700 pb-8">
              <h3 className="text-gray-300 font-bold mb-2">App Theme</h3>
              <select value={appTheme} onChange={(e) => setAppTheme(e.target.value)} className="bg-[#1E1F22] text-gray-200 p-2 rounded outline-none border border-gray-900 w-64">
                <option value="dark">Dark (Discord Default)</option>
                <option value="black">AMOLED Black</option>
                <option value="light">Light Mode</option>
              </select>
            </div>

            <div>
              <h3 className="text-gray-300 font-bold mb-2">Theme Accent Color</h3>
              <div className="flex space-x-3">
                {['#5865F2', '#23A559', '#F23F42', '#FEE75C', '#EB459E'].map(color => (
                  <div key={color} onClick={() => setAccentColor(color)} className={`w-10 h-10 rounded-full cursor-pointer border-4 transition-all ${accentColor === color ? 'border-white scale-110' : 'border-transparent hover:scale-105'}`} style={{ backgroundColor: color }}></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}