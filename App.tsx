
import React, { useState, useEffect, useRef } from 'react';
import { User, UserRole, Driver, Ride } from './types';
import {
  auth,
  signOut,
  getUserProfile,
  saveDeviceToken,
  updateUserToken,
  onAuthStateChanged,
  checkDeviceBlacklist,
  logUserDevice,
  getDeviceFingerprint,
  subscribeToUser,
  db // Import db
} from './services/firebase';
import { doc, getDoc } from 'firebase/firestore'; // Import firestore functions

import { PushNotifications } from '@capacitor/push-notifications';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

import PassengerApp from './views/PassengerApp';
import DriverApp from './views/DriverApp';
import AdminPanel from './views/AdminPanel';
import AuthScreen from './views/AuthScreen';
import PasskeyPrompt from './components/PasskeyPrompt';
import { SideMenu } from './components/SideMenu';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { Button } from './components/ui/Button';
import WalletTopUp from './views/WalletTopUp';
import PaymentSuccess from './views/PaymentSuccess';
import RideHistory from './views/RideHistory';
import UserProfile from './views/UserProfile';
import DriverRegistration from './views/DriverRegistration';
import DriverAnalytics from './views/DriverAnalytics';
import SupportView from './views/SupportView';
import SOSButton from './components/SOSButton';

declare global {
  interface Window {
    saveDeviceToken: (token: string) => void;
    handleGoogleSignIn: (token: string) => void;
  }
}

function AppContent() {
  const { isRTL, t } = useLanguage();

  const [currentUser, setCurrentUser] = useState<User | Driver | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false);
  const [isDriverMode, setIsDriverMode] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isDeviceBanned, setIsDeviceBanned] = useState(false);
  
  // Rebooking State
  const [rebookData, setRebookData] = useState<{ ride: Ride, preferSameDriver: boolean } | null>(null);

  const [currentView, setCurrentView] = useState<'HOME' | 'PROFILE' | 'HISTORY' | 'DRIVER_REGISTRATION' | 'WALLET' | 'PAYMENT_SUCCESS' | 'DRIVER_CHECKOUTS' | 'DRIVER_EARNINGS' | 'DRIVER_CANCELED' | 'DRIVER_PENDING' | 'SUPPORT'>('HOME');

  const notificationAudioRef = useRef<HTMLAudioElement | null>(null);

  /* =====================================================
      PERMISSIONS HELPERS (Native)
  ===================================================== */
  const requestGPSPermissions = async () => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const status = await Geolocation.requestPermissions();
      if (status.location === 'granted') {
        console.log("GPS Granted");
      }
    } catch (e) {
      console.error("GPS Permissions Error:", e);
    }
  };

  const setupPushChannels = async () => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await PushNotifications.createChannel({
        id: 'rides-channel',
        name: 'تنبيهات الرحلات',
        description: 'إشعارات طلبات الرحلات والدفع',
        importance: 5, // الرقم 5 يعني "أهمية قصوى" وهو ما يجعله يظهر من الأعلى
        visibility: 1,
        sound: 'push_sound.mp3', // إذا أردت صوت مخصص لـ "وصلني"
        vibration: true,
      });
      console.log("Notification Channel 'rides-channel' created.");
    } catch (e) {
      console.error("Error creating push channel:", e);
    }
  };

  const requestPushPermissions = async () => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      let permStatus = await PushNotifications.checkPermissions();
      if (permStatus.receive === 'prompt') {
        permStatus = await PushNotifications.requestPermissions();
      }
      if (permStatus.receive === 'granted') {
        await PushNotifications.register();
        await setupPushChannels();
      }
    } catch (e) {
      console.error("Push Permissions Error:", e);
    }
  };

  /* =====================================================
      REAL-TIME BAN ENFORCEMENT
  ===================================================== */
  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = subscribeToUser(currentUser.id, async (userProfile) => {
        if (userProfile) {
            if (userProfile.isBanned) {
                setIsDeviceBanned(true);
                setIsLoading(false);
                setCurrentUser(null);
                await signOut();
            } else {
                setCurrentUser(userProfile); // Keep profile in sync
            }
        }
    });
    return () => unsubscribe();
  }, [currentUser?.id]);

  /* =====================================================
      🔐 AUTH STATE & INIT
  ===================================================== */
  useEffect(() => {
    if (isDeviceBanned) return;

    const urlParams = new URLSearchParams(window.location.search);
    const pathName = window.location.pathname;
    
    if (urlParams.get('success') === 'true' || pathName === '/payment-success') {
        setCurrentView('PAYMENT_SUCCESS');
        window.history.replaceState({}, '', '/');
    }

    notificationAudioRef.current = new Audio(
      'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3'
    );

    if (Capacitor.isNativePlatform()) {
        CapacitorApp.addListener('appUrlOpen', data => {
            if (data.url.includes('success=true') || data.url.includes('payment-success')) {
                setCurrentView('PAYMENT_SUCCESS');
            }
        });

        PushNotifications.removeAllListeners();
        
        PushNotifications.addListener('pushNotificationReceived', async (notification) => {
          // This logic plays a sound for background notifications to alert the driver.
          // The DriverApp itself uses a direct subscription for UI updates and foreground sounds.
          if (isDriverMode && notification.data?.type === 'NEW_RIDE_REQUEST' && notification.data.rideId) {
            if (notificationAudioRef.current) notificationAudioRef.current.play().catch(() => {});
          } else {
            if (notificationAudioRef.current) notificationAudioRef.current.play().catch(() => {});
          }
        });

        PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
          // Handle navigation
        });

        PushNotifications.addListener('registration', (token) => {
          if (currentUser) updateUserToken(currentUser.id, token.value);
        });
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: any) => {
      if (firebaseUser) {
        // 1. Stabilization Delay
        await new Promise(resolve => setTimeout(resolve, 500));

        // 2. Security Check (Device Blacklist)
        try {
            const deviceId = await getDeviceFingerprint();
            if (deviceId) {
                const isBanned = await checkDeviceBlacklist(deviceId);
                if (isBanned) {
                  setIsDeviceBanned(true);
                  setIsLoading(false);
                  await signOut(); 
                  return;
                }
            }
        } catch (e) {
            console.error("Security Check Skipped", e);
        }

        // 3. Profile Fetch & Handling
        try {
            const profile = await getUserProfile(firebaseUser.uid);
            
            if (profile) {
              // 3.1 Security Check (Account Ban)
              if (profile.isBanned) {
                  setIsDeviceBanned(true);
                  setIsLoading(false);
                  await signOut();
                  return;
              }

              // --- EXISTING USER ---
              setCurrentUser(profile);
              setIsDriverMode(profile.role === UserRole.DRIVER);
              logUserDevice(profile.id);

              if (profile.hasPasskey && profile.passcode) {
                 setIsLocked(true);
              }

              if (Capacitor.isNativePlatform()) {
                 await requestPushPermissions();
                 await requestGPSPermissions();
              }

              if (!Capacitor.isNativePlatform() && Notification.permission === 'default') {
                 setShowNotificationPrompt(true);
              }
            } else {
              // --- NEW USER (Profile Setup) ---
              // Important: Do not sign out. Allow AuthScreen to render and trigger registration.
              console.log("New user detected, redirecting to profile setup...");
              setCurrentUser(null); 
            }
        } catch (err) {
            console.error("Critical Profile Error", err);
            // On critical error, we might want to stay on AuthScreen to allow retry
            setCurrentUser(null);
        }
      } else {
        // --- LOGGED OUT ---
        setCurrentUser(null);
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser?.id, isDeviceBanned, isDriverMode]); 

  const handleRequestNotificationPermission = async () => {
    if (!currentUser) return;
    await saveDeviceToken(currentUser.id);
    setShowNotificationPrompt(false);
  };

  const handleLogout = async () => {
    setIsLoading(true);
    setCurrentUser(null);
    setIsDriverMode(false);
    setIsDrawerOpen(false);
    setCurrentView('HOME');
    setIsLocked(false);

    if (Capacitor.isNativePlatform()) {
        PushNotifications.removeAllListeners();
    }

    setTimeout(async () => {
        try {
            await signOut();
        } catch (e) {
            console.error("Sign out error", e);
        } finally {
            setIsLoading(false);
        }
    }, 300);
  };

  const handleNavigate = (view: any) => {
    setCurrentView(view);
    setIsDrawerOpen(false);
  };

  const handleRebook = (ride: Ride, preferSameDriver: boolean) => {
      setRebookData({ ride, preferSameDriver });
      setCurrentView('HOME');
  };

  if (isDeviceBanned) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gray-900 px-6 text-center" dir={isRTL ? 'rtl' : 'ltr'}>
         <div className="w-24 h-24 bg-red-600 rounded-full flex items-center justify-center mb-6 animate-pulse">
            <i className="fas fa-ban text-5xl text-white"></i>
         </div>
         <h1 className="text-3xl font-black text-white mb-4">Account Suspended</h1>
         <p className="text-gray-400 font-medium mb-8">Your account or device has been banned due to policy violations.</p>
         <button onClick={handleLogout} className="px-6 py-3 bg-gray-800 text-white rounded-xl font-bold">Close App</button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gray-900 overflow-hidden" dir="ltr">
         <div className="flex flex-col items-center justify-center w-full max-w-md relative px-6">
            <div className="animate-fade-in-up text-center z-20">
               <h1 className="text-6xl font-bold tracking-tight text-white font-sans drop-shadow-lg">
                 {isRTL ? 'وصلني' : 'Waslny'}<span className="text-[#FFC90E]">.</span>
               </h1>
               <div className="mt-8 flex justify-center">
                  <div className="w-10 h-10 border-4 border-gray-700 border-t-[#FFC90E] rounded-full animate-spin"></div>
               </div>
            </div>
         </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen onLoginSuccess={(u) => { setCurrentUser(u); setIsDriverMode(u.role === UserRole.DRIVER); }} />;
  }

  if (isLocked && currentUser.passcode) {
      return (
          <PasskeyPrompt 
              user={currentUser} 
              onSuccess={() => setIsLocked(false)}
              onLogout={handleLogout}
          />
      );
  }

  return (
    <div className="h-full h-[100dvh] w-full overflow-hidden bg-[#1f2025] font-sans">
      <SideMenu 
        isOpen={isDrawerOpen} 
        onClose={() => setIsDrawerOpen(false)} 
        user={currentUser}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        onToggleDriverMode={() => {
            if (isDriverMode) setIsDriverMode(false);
            else if (currentUser.role === UserRole.DRIVER) setIsDriverMode(true);
            else setCurrentView('DRIVER_REGISTRATION');
            setIsDrawerOpen(false);
        }}
        isDriverMode={isDriverMode}
      />

      <div 
        className={`h-full h-[100dvh] w-full flex flex-col relative bg-gray-100 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isDrawerOpen 
            ? `transform scale-[0.84] ${isRTL ? '-translate-x-[70%]' : 'translate-x-[70%]'} rounded-[32px] overflow-hidden pointer-events-none` 
            : 'transform-none rounded-none'
        }`}
      >
        {isDrawerOpen && <div className="absolute inset-0 z-[60] bg-black/10" onClick={() => setIsDrawerOpen(false)}></div>}

        {showNotificationPrompt && !Capacitor.isNativePlatform() && (
            <div className="fixed inset-0 z-[110] bg-black/60 flex items-end justify-center p-4">
                <div className="bg-white w-full max-w-sm rounded-[32px] p-8 text-center">
                    <h2 className="text-2xl font-black mb-4">تفعيل الإشعارات</h2>
                    <p className="text-gray-500 text-sm mb-6">تابع حالة رحلتك وعروض السائقين في وقتها الحقيقي.</p>
                    <div className="flex flex-col gap-3">
                        <Button onClick={handleRequestNotificationPermission} className="h-14">تفعيل الآن</Button>
                        <button onClick={() => setShowNotificationPrompt(false)} className="text-gray-400 text-sm">ليس الآن</button>
                    </div>
                </div>
            </div>
        )}

        <div className="flex-1 relative h-full w-full overflow-hidden">
          {currentView === 'HOME' && (
            <>
              <div className="absolute top-safe mt-4 left-4 right-4 z-50 flex justify-between items-start pointer-events-none">
                <button 
                  onClick={() => setIsDrawerOpen(true)} 
                  className="pointer-events-auto w-10 h-10 bg-white shadow-md rounded-full flex items-center justify-center hover:bg-gray-50 transition-colors"
                >
                  <i className="fas fa-bars text-gray-700"></i>
                </button>
              </div>

              {currentUser.role === UserRole.ADMIN ? <AdminPanel /> : isDriverMode ? (
                 <DriverApp 
                    driver={currentUser as Driver} 
                    onNavigateToProfile={() => setCurrentView('PROFILE')} 
                    onLogout={handleLogout}
                 />
              ) : (
                 <PassengerApp 
                    user={currentUser} 
                    rebookData={rebookData} 
                    clearRebookData={() => setRebookData(null)}
                 />
              )}
            </>
          )}
          
          {currentView === 'DRIVER_REGISTRATION' && (
              <DriverRegistration 
                userId={currentUser.id} 
                baseUser={currentUser} 
                onComplete={(data) => { 
                    setCurrentUser(prev => ({ ...prev, ...data } as User | Driver));
                    setCurrentView('HOME'); 
                    alert(t('alert_success_submission')); 
                }} 
                onBack={() => setCurrentView('HOME')} 
              />
          )}

          {currentView === 'DRIVER_CHECKOUTS' && <DriverAnalytics user={currentUser} initialTab="CHECKOUTS" onBack={() => setCurrentView('HOME')} />}
          {currentView === 'DRIVER_EARNINGS' && <DriverAnalytics user={currentUser} initialTab="CHECKOUTS" onBack={() => setCurrentView('HOME')} />}
          {currentView === 'DRIVER_CANCELED' && <DriverAnalytics user={currentUser} initialTab="CANCELED" onBack={() => setCurrentView('HOME')} />}
          {currentView === 'DRIVER_PENDING' && <DriverAnalytics user={currentUser} initialTab="PENDING" onBack={() => setCurrentView('HOME')} />}

          {currentView === 'PROFILE' && <UserProfile user={currentUser} onBack={() => setCurrentView('HOME')} onNavigate={(view) => setCurrentView(view as any)} />}
          {currentView === 'WALLET' && <WalletTopUp user={currentUser} onBack={() => setCurrentView('PROFILE')} />}
          {currentView === 'PAYMENT_SUCCESS' && <PaymentSuccess onContinue={() => setCurrentView('HOME')} />}
          {currentView === 'HISTORY' && <RideHistory user={currentUser} onBack={() => setCurrentView('HOME')} onRebook={handleRebook} />}
          {currentView === 'SUPPORT' && <SupportView user={currentUser} onBack={() => setCurrentView('HOME')} />}
        </div>
      </div>
    </div>
  );
}

const App = () => {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
};

export default App;
