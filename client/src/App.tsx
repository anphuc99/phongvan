import React, { useState } from 'react';
import SetupScreen, { SessionConfig } from './components/SetupScreen';
import ChatScreen from './components/ChatScreen';

type Screen = 'setup' | 'chat';

const App: React.FC = () => {
  const [currentScreen, setCurrentScreen] = useState<Screen>('setup');
  const [sessionConfig, setSessionConfig] = useState<SessionConfig | null>(null);

  const handleStart = (config: SessionConfig) => {
    setSessionConfig(config);
    setCurrentScreen('chat');
  };

  const handleBack = () => {
    setCurrentScreen('setup');
    setSessionConfig(null);
  };

  return (
    <div className="app">
      {currentScreen === 'setup' && (
        <SetupScreen onStart={handleStart} />
      )}
      {currentScreen === 'chat' && sessionConfig && (
        <ChatScreen
          key={sessionConfig.topic + Date.now()} // Force remount on new session
          config={sessionConfig}
          onBack={handleBack}
        />
      )}
    </div>
  );
};

export default App;
