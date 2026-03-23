/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, Component, ReactNode } from 'react';
import { 
  Compass, 
  Map, 
  Zap, 
  User, 
  Shield, 
  ChevronRight, 
  Star, 
  Moon, 
  Sun,
  LayoutGrid,
  Sparkles,
  ArrowUpRight,
  Heart,
  MessageCircle,
  Trophy,
  Crown,
  Medal,
  Gem,
  RefreshCcw,
  Briefcase,
  Users,
  Globe,
  CheckCircle2,
  Clock,
  Wind,
  Lightbulb,
  AlertCircle,
  Trash2,
  Phone,
  Lock,
  Camera,
  ArrowLeft,
  LogOut,
  Eye,
  EyeOff,
  Hash,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import { db, auth } from './firebase';
import { 
  collection, 
  doc, 
  addDoc,
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  where,
  orderBy, 
  onSnapshot, 
  updateDoc, 
  arrayUnion, 
  arrayRemove, 
  serverTimestamp,
  Timestamp,
  getDocFromServer,
  deleteDoc
} from 'firebase/firestore';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
const model = "gemini-3-flash-preview";

// --- Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo?: any[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

class ErrorBoundary extends Component<any, any> {
  state = { hasError: false, error: null as any };

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      let message = "حدث خطأ ما. يرجى المحاولة لاحقاً.";
      try {
        const parsed = JSON.parse(this.state.error.message);
        if (parsed.error.includes('insufficient permissions')) {
          message = "عذراً، ليس لديك الصلاحية للقيام بهذا الإجراء.";
        }
      } catch (e) {}
      
      return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-center">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-[2.5rem] space-y-4 max-w-md">
            <AlertCircle size={48} className="text-red-500 mx-auto" />
            <h2 className="text-xl font-bold text-white">خطأ في النظام</h2>
            <p className="text-slate-400 text-sm">{message}</p>
            <button 
              onClick={() => window.location.reload()}
              className="w-full bg-indigo-600 text-white py-3 rounded-2xl font-bold"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }
    return (this as any).props.children;
  }
}

// --- Types ---
interface Level {
  name: string;
  minDays: number;
  color: string;
  icon: React.ElementType;
  bg: string;
}

interface UserProfile {
  name: string;
  surname: string;
  age: string;
  photo: string | null;
  id: string;
}

interface Milestone {
  id: number;
  label: string;
  days: number;
  reached: boolean;
}

// --- Constants ---
const LEVELS: Level[] = [
  { name: "مبتدئ", minDays: 0, color: "text-slate-400", icon: Compass, bg: "bg-slate-500/20" },
  { name: "برونزي", minDays: 15, color: "text-orange-400", icon: Medal, bg: "bg-orange-500/20" },
  { name: "فضي", minDays: 30, color: "text-slate-300", icon: Medal, bg: "bg-slate-400/20" },
  { name: "ذهبي", minDays: 60, color: "text-amber-400", icon: Trophy, bg: "bg-amber-500/20" },
  { name: "ألماسي", minDays: 90, color: "text-cyan-400", icon: Gem, bg: "bg-cyan-500/20" },
  { name: "النخبة", minDays: 120, color: "text-indigo-400", icon: Shield, bg: "bg-indigo-500/20" },
  { name: "الأسطورة", minDays: 150, color: "text-purple-400", icon: Crown, bg: "bg-purple-500/20" },
  { name: "البطل", minDays: 250, color: "text-red-400", icon: Zap, bg: "bg-red-500/20" },
  { name: "الحكيم", minDays: 280, color: "text-emerald-400", icon: Sparkles, bg: "bg-emerald-500/20" },
  { name: "المتعافي الكامل", minDays: 365, color: "text-yellow-400", icon: Star, bg: "bg-yellow-500/20" },
];

// --- Components ---
const BreathingText = () => {
  const [text, setText] = useState('شهيق');
  
  useEffect(() => {
    const interval = setInterval(() => {
      setText(prev => {
        if (prev === 'شهيق') return 'كتم';
        if (prev === 'كتم') return 'زفير';
        return 'شهيق';
      });
    }, 4000); // Rough approximation for 4-7-8
    return () => clearInterval(interval);
  }, []);

  return <span>{text}</span>;
};

const LevelBadge = ({ level, size = "md", active = false }: { level: Level, size?: "sm" | "md" | "lg", active?: boolean }) => {
  const sizeClasses = {
    sm: "w-10 h-10 p-2 text-lg",
    md: "w-16 h-16 p-3 text-2xl",
    lg: "w-24 h-24 p-5 text-4xl"
  };

  const iconSize = {
    sm: 18,
    md: 28,
    lg: 42
  };

  return (
    <div className={`relative flex items-center justify-center rounded-2xl transition-all duration-500 ${sizeClasses[size]} ${
      active 
        ? `${level.bg} border-2 border-white/20 shadow-lg shadow-${level.color.split('-')[1]}-500/20` 
        : "bg-slate-800/50 border border-slate-700 opacity-40"
    }`}>
      {/* Glow Effect for active badges */}
      {active && (
        <div className={`absolute inset-0 blur-xl opacity-30 rounded-full bg-current ${level.color}`} />
      )}
      
      <level.icon 
        size={iconSize[size]} 
        className={`relative z-10 ${active ? level.color : "text-slate-600"}`} 
        fill={active ? "currentColor" : "none"}
        strokeWidth={2.5}
      />

      {/* Decorative Ring */}
      {active && (
        <div className="absolute inset-0 border border-white/10 rounded-2xl pointer-events-none" />
      )}
    </div>
  );
};

export default function App() {
  const [startDate, setStartDate] = useState<number | null>(null);
  const [now, setNow] = useState<number>(Date.now());

  // Update 'now' every second to keep the counter live
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const [activeTab, setActiveTab] = useState('journey');
  const [showSOS, setShowSOS] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [sosMode, setSosMode] = useState<'menu' | 'breathing' | 'reminders'>('menu');
  const [greeting, setGreeting] = useState('');
  const [posts, setPosts] = useState<{user: string, userPhoto?: string | null, text: string, likes: number, id: number, isAI?: boolean, liked?: boolean}[]>([]);
  const [newPostText, setNewPostText] = useState('');
  const [isModerating, setIsModerating] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [aiMessages, setAiMessages] = useState<{role: 'user' | 'assistant', text: string, id: number}[]>([
    { id: 1, role: 'assistant', text: 'أهلاً بك يا بطل! أنا رفيقك في رحلة التعافي. كيف يمكنني مساعدتك اليوم؟' }
  ]);
  const [newAiMessage, setNewAiMessage] = useState('');
  const [isAiTyping, setIsAiTyping] = useState(false);
  
  // Auth State
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authMode, setAuthMode] = useState<'signup' | 'authenticated'>('signup');
  const [signupData, setSignupData] = useState({ name: '', surname: '', age: '' });
  const [verificationCode, setVerificationCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showRecovery, setShowRecovery] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editProfileData, setEditProfileData] = useState({ name: '', surname: '', age: '' });

  const developerEmail = "mogtiahmad@gmail.com";

  // Test connection
  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    }
    testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Load user from localStorage (initial sync)
    const savedUser = localStorage.getItem('recovery_user');
    if (savedUser && !user) {
      setUser(JSON.parse(savedUser));
      setAuthMode('authenticated');
    }
    
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
    
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('صباح الخير');
    else if (hour < 18) setGreeting('طاب يومك');
    else setGreeting('مساء الخير');
  }, []);

  // Sync Journey Data
  useEffect(() => {
    if (!isAuthReady || !auth.currentUser || authMode !== 'authenticated' || !user) return;

    const journeyRef = doc(db, 'journeys', auth.currentUser.uid);
    const unsubscribe = onSnapshot(journeyRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.startDate) {
          setStartDate(data.startDate.toMillis());
        }
      } else {
        // Initial sync from local to cloud
        const localStart = localStorage.getItem('recovery_start_date');
        if (localStart) {
          setDoc(journeyRef, {
            userId: auth.currentUser?.uid,
            startDate: Timestamp.fromMillis(parseInt(localStart)),
            lastRelapse: serverTimestamp()
          }).catch(err => handleFirestoreError(err, OperationType.WRITE, 'journeys'));
        }
      }
    }, (err) => handleFirestoreError(err, OperationType.GET, 'journeys'));

    return () => unsubscribe();
  }, [isAuthReady, authMode, user]);

  // Sync Posts
  useEffect(() => {
    if (!isAuthReady || !auth.currentUser) return;

    const q = query(collection(db, 'posts'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const cloudPosts = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id,
        timestamp: doc.data().timestamp?.toMillis() || Date.now()
      })) as any[];
      
      setPosts(cloudPosts);
    }, (err) => {
      // Only handle error if we are still authenticated
      if (auth.currentUser) {
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    });

    return () => unsubscribe();
  }, [isAuthReady, auth.currentUser]);

  const handleStart = async () => {
    const timestamp = Date.now();
    setStartDate(timestamp);
    localStorage.setItem('recovery_start_date', timestamp.toString());
    if (auth.currentUser) {
      await setDoc(doc(db, 'journeys', auth.currentUser.uid), {
        userId: auth.currentUser.uid,
        startDate: Timestamp.fromMillis(timestamp),
        lastRelapse: serverTimestamp()
      }).catch(err => handleFirestoreError(err, OperationType.WRITE, 'journeys'));
    }
  };

  const handleReset = () => {
    setShowResetConfirm(true);
  };

  const confirmReset = async () => {
    setStartDate(null);
    localStorage.removeItem('recovery_start_date');
    setShowSOS(false);
    setShowResetConfirm(false);
    if (auth.currentUser) {
      await updateDoc(doc(db, 'journeys', auth.currentUser.uid), {
        startDate: null,
        lastRelapse: serverTimestamp()
      }).catch(err => handleFirestoreError(err, OperationType.UPDATE, 'journeys'));
    }
  };

  const handleAddPost = async () => {
    if (!newPostText.trim() || !user || !auth.currentUser) {
      setModerationError('يرجى تسجيل الدخول أولاً.');
      return;
    }
    
    setIsModerating(true);
    setModerationError(null);

    try {
      // Real AI Moderation using Gemini
      const moderationPrompt = `
        أنت مراقب محتوى ذكي لمجتمع "أبطال التعافي". مهمتك هي فحص المنشورات.
        القواعد:
        1. يسمح بمناقشة التعافي حتى لو استخدمت كلمات مثل (إباحية، عادة سرية، قضيب، انتصاب) طالما السياق هو التعافي أو طلب المساعدة.
        2. يمنع منعاً باتاً: الشتائم، الكلام المخل بالأدب خارج سياق التعافي، التحريض على الانتكاس، أو قول أن "التعافي شيء سيء" أو "البورن شيء جيد".
        3. إذا كان المنشور سلبياً ضد فكرة التعافي أو يحتوي على شتائم، يجب رفضه.
        
        المنشور: "${newPostText}"
        
        رد بكلمة واحدة فقط: "ALLOWED" إذا كان مقبولاً، أو "BLOCKED" إذا كان مخالفاً.
      `;

      let decision = 'ALLOWED';
      try {
        const result = await genAI.models.generateContent({
          model: model,
          contents: [{ parts: [{ text: moderationPrompt }] }],
        });
        decision = result.text?.trim().toUpperCase() || 'ALLOWED';
      } catch (aiErr) {
        console.error("Moderation AI failed, bypassing to manual rules:", aiErr);
        // If AI fails, we allow it but it will still be subject to Firestore rules
      }

      if (decision === 'BLOCKED') {
        setModerationError('عذراً، هذا المنشور مخالف لقوانين المجتمع أو يحتوي على محتوى سلبي تجاه التعافي.');
        setIsModerating(false);
        return;
      }

      const postData = {
        authorId: auth.currentUser.uid,
        authorName: user.name,
        authorPhoto: user.photo || null,
        content: newPostText,
        timestamp: serverTimestamp(),
        likes: []
      };

      await addDoc(collection(db, 'posts'), postData);
      setNewPostText('');
      setIsModerating(false);

    } catch (error) {
      console.error("Post Error:", error);
      let errorMsg = 'حدث خطأ أثناء النشر. يرجى المحاولة مرة أخرى.';
      if (error instanceof Error) {
        if (error.message.includes('permission')) {
          errorMsg = 'ليس لديك صلاحية للنشر. تأكد من تسجيل الدخول.';
        } else if (error.message.includes('quota')) {
          errorMsg = 'تم تجاوز الحصة المسموح بها. يرجى المحاولة غداً.';
        }
      }
      setModerationError(errorMsg);
      setIsModerating(false);
    }
  };

  const handleLikePost = async (postId: string) => {
    if (!auth.currentUser) return;
    const postRef = doc(db, 'posts', postId);
    try {
      const postSnap = await getDoc(postRef);
      if (!postSnap.exists()) return;
      
      const likes = postSnap.data().likes || [];
      const liked = likes.includes(auth.currentUser.uid);

      await updateDoc(postRef, {
        likes: liked ? arrayRemove(auth.currentUser.uid) : arrayUnion(auth.currentUser.uid)
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const handleSendAiMessage = async () => {
    if (!newAiMessage.trim()) return;

    const userMsg = { role: 'user' as const, text: newAiMessage, id: Date.now() };
    setAiMessages(prev => [...prev, userMsg]);
    const currentMsg = newAiMessage;
    setNewAiMessage('');
    setIsAiTyping(true);

    try {
      const prompt = `
        أنت "مدرس التعافي" (Recovery Teacher)، خبير متخصص وحكيم في مساعدة الأشخاص على التعافي من إدمان الإباحية والعادات السرية والتعلق الرقمي.
        
        قواعدك الصارمة:
        1. تخصصك الوحيد هو (التعافي، الإدمان، الإباحية، العادات السيئة، بناء العادات الإيجابية، الصحة النفسية المتعلقة بالتعافي).
        2. إذا سألك المستخدم عن أي شيء خارج هذا التخصص (مثل: الطبخ، البرمجة، أخبار السياسة، الرياضة العالمية، أو أي موضوع عام)، يجب عليك الاعتذار بلباقة وإخباره أنك هنا فقط لمساعدته في رحلة التعافي.
        3. أسلوبك: مشجع، داعم، وقور، ويستخدم حقائق علمية ونفسية لتعزيز العزيمة.
        4. استخدم اللغة العربية المفهومة (الفصحى البسيطة أو العامية الراقية).
        
        رسالة المستخدم: "${currentMsg}"
        
        رد الآن كمدرس للتعافي:
      `;

      const result = await genAI.models.generateContent({
        model: model,
        contents: [{ parts: [{ text: prompt }] }],
      });

      const aiText = result.text?.trim() || "أنا هنا لدعمك دائماً.";
      const aiMsg = { role: 'assistant' as const, text: aiText, id: Date.now() + 1 };
      setAiMessages(prev => [...prev, aiMsg]);
    } catch (error) {
      console.error("AI Assistant Error:", error);
      const errorMsg = { role: 'assistant' as const, text: "عذراً، واجهت مشكلة في الاتصال. أنا معك دائماً في قلبك!", id: Date.now() + 1 };
      setAiMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsAiTyping(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
    }
  };

  // Calculate elapsed time
  const timeInfo = useMemo(() => {
    if (!startDate) return { days: 0, hours: 0, minutes: 0, seconds: 0, totalDays: 0 };
    
    const diff = now - startDate;
    const seconds = Math.floor((diff / 1000) % 60);
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    return { days, hours, minutes, seconds, totalDays: days };
  }, [startDate, now]);

  const handleSignup = async () => {
    setAuthError(null);
    if (!signupData.name || !signupData.surname || !signupData.age) {
      setAuthError('يرجى إكمال كافة البيانات');
      return;
    }
    
    if (signupData.name.length > 15) {
      setAuthError('الاسم يجب أن لا يتجاوز 15 حرفاً');
      return;
    }

    if (signupData.surname.length > 15) {
      setAuthError('اللقب يجب أن لا يتجاوز 15 حرفاً');
      return;
    }

    const ageNum = parseInt(signupData.age);
    if (isNaN(ageNum) || ageNum < 10 || ageNum > 100) {
      setAuthError('يرجى إدخال عمر صحيح (بين 10 و 100)');
      return;
    }

    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      const uid = auth.currentUser!.uid;
      
      const newUser: UserProfile = {
        name: signupData.name,
        surname: signupData.surname,
        age: signupData.age,
        photo: profileImage,
        id: uid
      };

      await setDoc(doc(db, 'users', uid), {
        ...newUser,
        uid,
        createdAt: serverTimestamp()
      });

      setUser(newUser);
      localStorage.setItem('recovery_user', JSON.stringify(newUser));
      setAuthMode('authenticated');
    } catch (err) {
      console.error(err);
      setAuthError('حدث خطأ أثناء إنشاء الحساب. حاول مرة أخرى.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('recovery_user');
    setUser(null);
    setAuthMode('signup');
  };

  const handleUpdateProfile = async () => {
    if (!user || !auth.currentUser) return;
    
    if (!editProfileData.name || !editProfileData.surname || !editProfileData.age) {
      alert('يرجى إكمال كافة البيانات');
      return;
    }

    if (editProfileData.name.length > 15 || editProfileData.surname.length > 15) {
      alert('الاسم واللقب يجب أن لا يتجاوزا 15 حرفاً');
      return;
    }

    try {
      const updatedUser = {
        ...user,
        name: editProfileData.name,
        surname: editProfileData.surname,
        age: editProfileData.age
      };

      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        name: editProfileData.name,
        surname: editProfileData.surname,
        age: editProfileData.age
      });

      setUser(updatedUser);
      localStorage.setItem('recovery_user', JSON.stringify(updatedUser));
      setIsEditingProfile(false);
    } catch (err) {
      console.error(err);
      alert('حدث خطأ أثناء تحديث البيانات');
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfileImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const days = timeInfo.totalDays;

  // Calculate current level and next level
  const { currentLevel, nextLevel, progressToNext } = useMemo(() => {
    let current = LEVELS[0];
    let next = LEVELS[1];
    
    for (let i = 0; i < LEVELS.length; i++) {
      if (days >= LEVELS[i].minDays) {
        current = LEVELS[i];
        next = LEVELS[i + 1] || LEVELS[i];
      } else {
        break;
      }
    }

    const range = next.minDays - current.minDays;
    let progress = 0;
    if (range === 0) {
      progress = 100;
    } else {
      progress = Math.min(100, ((days - current.minDays) / range) * 100);
    }

    return { currentLevel: current, nextLevel: next, progressToNext: progress };
  }, [days]);

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#0F172A] text-slate-200 font-sans pb-28">
      <AnimatePresence mode="wait">
        {authMode !== 'authenticated' ? (
          <motion.div 
            key="auth"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="min-h-screen flex items-center justify-center p-6 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-indigo-900/20 via-slate-950 to-slate-950"
          >
            <div className="w-full max-w-md space-y-8">
              <div className="text-center space-y-4">
                <div className="mx-auto w-24 h-24 bg-indigo-600 rounded-[2.5rem] flex items-center justify-center text-white shadow-2xl shadow-indigo-500/20 mb-2 overflow-hidden">
                  <img 
                    src="https://cdn-icons-png.flaticon.com/512/744/744922.png" 
                    alt="Logo" 
                    className="w-16 h-16 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="space-y-1">
                  <h1 className="text-4xl font-black text-white tracking-tight">مرحباً بك في</h1>
                  <h2 className="text-2xl font-bold text-indigo-400">تطبيق رحلة تعافي</h2>
                </div>
                <p className="text-slate-400 text-sm px-6">نحن هنا لندعمك في كل خطوة من رحلتك نحو حياة أفضل</p>
              </div>

              <AnimatePresence mode="wait">
                {authMode === 'signup' && (
                  <motion.div
                    key="signup"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="bg-slate-900/50 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-xl space-y-6 shadow-2xl"
                  >
                    <div className="space-y-2 text-center">
                      <h3 className="text-xl font-bold text-white">إنشاء حسابك الخاص</h3>
                      <p className="text-slate-500 text-xs">أدخل بياناتك للبدء فوراً</p>
                    </div>

                    <div className="flex justify-center mb-4">
                      <div className="relative group">
                        <div className="w-20 h-20 bg-slate-800 rounded-[1.5rem] border-2 border-dashed border-slate-700 flex items-center justify-center overflow-hidden">
                          {profileImage ? (
                            <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
                          ) : (
                            <Camera size={28} className="text-slate-600" />
                          )}
                        </div>
                        <input 
                          type="file" 
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="absolute -bottom-1 -right-1 bg-indigo-600 p-1.5 rounded-lg text-white shadow-lg">
                          <Camera size={12} />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <input 
                          type="text" 
                          placeholder="الاسم"
                          maxLength={15}
                          value={signupData.name}
                          onChange={(e) => setSignupData({...signupData, name: e.target.value})}
                          className="w-full bg-slate-800/50 border border-slate-700 rounded-2xl py-4 px-4 text-white focus:outline-none focus:border-indigo-500 transition-all text-sm"
                        />
                        <p className="text-[9px] text-slate-500 text-center">أقصى حد 15 حرفاً</p>
                      </div>
                      <div className="space-y-1">
                        <input 
                          type="text" 
                          placeholder="اللقب"
                          maxLength={15}
                          value={signupData.surname}
                          onChange={(e) => setSignupData({...signupData, surname: e.target.value})}
                          className="w-full bg-slate-800/50 border border-slate-700 rounded-2xl py-4 px-4 text-white focus:outline-none focus:border-indigo-500 transition-all text-sm"
                        />
                        <p className="text-[9px] text-slate-500 text-center">أقصى حد 15 حرفاً</p>
                      </div>
                    </div>
                    
                    <input 
                      type="number" 
                      placeholder="العمر"
                      value={signupData.age}
                      onChange={(e) => setSignupData({...signupData, age: e.target.value})}
                      className="w-full bg-slate-800/50 border border-slate-700 rounded-2xl py-4 px-4 text-white focus:outline-none focus:border-indigo-500 transition-all text-sm"
                    />

                    {authError && (
                      <motion.div 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-red-500/10 border border-red-500/20 p-4 rounded-2xl flex items-center gap-3 text-red-400 text-xs font-bold"
                      >
                        <AlertCircle size={18} />
                        {authError}
                      </motion.div>
                    )}

                    <button 
                      onClick={handleSignup}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-5 rounded-2xl font-bold text-lg shadow-xl shadow-indigo-900/20 transition-all active:scale-[0.98]"
                    >
                      إنشاء الحساب والبدء
                    </button>
                    
                    <div className="text-center">
                      <div className="pt-4 border-t border-slate-800/50 mt-4">
                        <button 
                          onClick={() => {
                            const dummyUser: UserProfile = {
                              name: 'أحمد',
                              surname: 'مقطي',
                              age: '25',
                              photo: null,
                              id: 'dev_account'
                            };
                            setUser(dummyUser);
                            localStorage.setItem('recovery_user', JSON.stringify(dummyUser));
                            setAuthMode('authenticated');
                          }}
                          className="text-slate-600 text-[10px] hover:text-slate-400 transition-colors"
                        >
                          دخول سريع (للمطور أحمد مقطي)
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Verification mode removed */}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : (
          <>
            {/* Top Bar */}
            <header className="px-6 py-8 flex justify-between items-end">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 overflow-hidden shadow-xl">
                  {user?.photo ? (
                    <img src={user.photo} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-indigo-400">
                      <User size={28} />
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-slate-400 text-sm font-medium mb-0.5">{greeting}، {user?.name}</p>
                  <h1 className="text-2xl font-black text-white tracking-tight">رحلة تعافي</h1>
                </div>
              </div>
              <button 
                onClick={handleLogout}
                className="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-red-400 shadow-xl active:scale-95 transition-transform"
              >
                <LogOut size={20} />
              </button>
            </header>

      <main className="px-6 space-y-8">
        <AnimatePresence mode="wait">
          {activeTab === 'journey' && (
            <motion.div
              key="journey"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              {/* Hero Image Section */}
              <div className="relative h-48 rounded-[2.5rem] overflow-hidden border border-slate-700 shadow-2xl">
                <img 
                  src="https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&q=80&w=1000" 
                  alt="New Day" 
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-6 right-8 left-8">
                  <h2 className="text-xl font-bold text-white mb-1">كل يوم هو بداية جديدة</h2>
                  <p className="text-slate-300 text-xs">أنت تصنع مستقبلك الآن، خطوة بخطوة.</p>
                </div>
              </div>

              {/* Journey Progress Card */}
              <section className="relative p-8 rounded-[2.5rem] bg-indigo-600 shadow-2xl shadow-indigo-900/40 overflow-hidden">
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-6">
                    <LevelBadge level={currentLevel} size="md" active={!!startDate} />
                    <div className="text-right">
                      <span className="text-indigo-200 text-xs font-bold uppercase tracking-widest">شارة المستوى</span>
                      <p className={`text-xl font-black ${startDate ? currentLevel.color : 'text-indigo-300'}`}>
                        {startDate ? currentLevel.name : 'لم تبدأ بعد'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4 mb-8">
                    {startDate && (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-white/10 border border-white/20 rounded-lg text-[8px] font-black text-white uppercase tracking-widest animate-pulse mb-1">
                        <div className="w-1 h-1 bg-emerald-400 rounded-full" />
                        Live Counter
                      </div>
                    )}
                    <div className="flex items-baseline gap-2">
                      <h2 className="text-7xl font-black text-white leading-none">{timeInfo.days}</h2>
                      <span className="text-indigo-100 font-bold text-xl">يوماً</span>
                    </div>
                    
                    {startDate && (
                      <div className="flex gap-4 text-indigo-100/80 font-mono text-sm">
                        <div className="flex flex-col">
                          <span className="text-white font-bold text-lg">{timeInfo.hours.toString().padStart(2, '0')}</span>
                          <span className="text-[10px] uppercase tracking-tighter">ساعة</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-white font-bold text-lg">{timeInfo.minutes.toString().padStart(2, '0')}</span>
                          <span className="text-[10px] uppercase tracking-tighter">دقيقة</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-white font-bold text-lg">{timeInfo.seconds.toString().padStart(2, '0')}</span>
                          <span className="text-[10px] uppercase tracking-tighter">ثانية</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Journey Path Visualization */}
                  <div className="relative h-2 bg-indigo-900/30 rounded-full mb-8">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${progressToNext}%` }}
                      className="absolute top-0 right-0 h-full bg-white rounded-full shadow-[0_0_15px_rgba(255,255,255,0.5)]"
                    />
                    <motion.div 
                      animate={{ right: `${progressToNext}%` }}
                      className="absolute -top-2 w-6 h-6 bg-white rounded-full border-4 border-indigo-600 flex items-center justify-center -translate-x-1/2"
                    >
                      <div className="w-1 h-1 bg-indigo-600 rounded-full" />
                    </motion.div>
                  </div>

                  <div className="flex justify-between items-center">
                    <div className="flex flex-col text-[10px] font-bold text-indigo-200 uppercase tracking-tighter">
                      <span>{currentLevel.name}</span>
                      {days < 365 ? (
                        <span>الهدف: {nextLevel.name}</span>
                      ) : (
                        <span>تم الختم!</span>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-3">
                      {!startDate ? (
                        <button 
                          onClick={handleStart}
                          className="bg-white text-indigo-600 px-8 py-3 rounded-2xl font-bold text-sm shadow-xl active:scale-95 transition-transform"
                        >
                          ابدأ الرحلة الآن
                        </button>
                      ) : (
                        <>
                          <button 
                            onClick={handleReset}
                            className="bg-red-500/20 hover:bg-red-500/30 text-red-100 border border-red-500/30 px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-colors"
                          >
                            <RefreshCcw size={14} />
                            تصفير
                          </button>
                          <div className="flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full backdrop-blur-md border border-white/20">
                            <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                            <span className="text-[10px] font-bold text-white uppercase tracking-tight">يعمل الآن</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Abstract Shapes */}
                <div className="absolute top-0 left-0 w-full h-full opacity-20 pointer-events-none">
                  <div className="absolute top-[-20%] left-[-10%] w-64 h-64 bg-white rounded-full blur-[80px]" />
                  <div className="absolute bottom-[-20%] right-[-10%] w-64 h-64 bg-indigo-400 rounded-full blur-[80px]" />
                </div>
              </section>

              {/* Bento Grid Stats */}
              <section className="grid grid-cols-2 gap-4">
                <div className="bg-slate-800/50 border border-slate-700 p-5 rounded-3xl space-y-3">
                  <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500">
                    <Star size={20} fill="currentColor" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{Math.floor(days / 5)}</p>
                    <p className="text-xs text-slate-400">أوسمة محققة</p>
                  </div>
                </div>
                <div className="bg-slate-800/50 border border-slate-700 p-5 rounded-3xl space-y-3">
                  <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{startDate ? '85%' : '0%'}</p>
                    <p className="text-xs text-slate-400">معدل الالتزام</p>
                  </div>
                </div>
              </section>

              {/* Daily Reflection / Quote */}
              <section className="bg-slate-800/30 border border-slate-700/50 p-6 rounded-3xl relative overflow-hidden">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-2 h-8 bg-indigo-500 rounded-full" />
                  <h3 className="font-bold text-lg text-white">تأمل اليوم</h3>
                </div>
                <p className="text-slate-300 leading-relaxed italic">
                  "التعافي ليس سباقاً، بل هو رحلة لاكتشاف ذاتك الحقيقية بعيداً عن القيود."
                </p>
                <button className="mt-6 flex items-center gap-2 text-indigo-400 font-bold text-sm group">
                  سجل مشاعرك الآن 
                  <ArrowUpRight size={18} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                </button>
              </section>

              {/* Level Path List */}
              <section className="space-y-4">
                <div className="flex justify-between items-center px-2">
                  <h3 className="font-bold text-lg text-white">مستويات القوة</h3>
                </div>
                <div className="space-y-3">
                  {LEVELS.map((lvl, idx) => (
                    <div 
                      key={idx} 
                      className={`p-4 rounded-3xl border flex items-center justify-between transition-all ${
                        days >= lvl.minDays && startDate
                          ? 'bg-slate-800/40 border-slate-700' 
                          : 'bg-slate-900/20 border-slate-800 opacity-50'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <LevelBadge level={lvl} size="sm" active={days >= lvl.minDays && !!startDate} />
                        <div>
                          <p className={`font-bold text-sm ${days >= lvl.minDays && startDate ? 'text-white' : 'text-slate-500'}`}>{lvl.name}</p>
                          <p className="text-[10px] opacity-60">{lvl.minDays} يوم</p>
                        </div>
                      </div>
                      {days >= lvl.minDays && startDate ? (
                        <div className={`text-[10px] font-bold px-3 py-1 rounded-full bg-white/5 ${lvl.color}`}>مكتمل</div>
                      ) : (
                        <div className="text-[10px] font-bold text-slate-600 px-2 py-1 italic">مغلق</div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'map' && (
            <motion.div
              key="map"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-6"
            >
              <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-[2.5rem] text-center space-y-4 relative overflow-hidden">
                <div className="relative z-10">
                  <div className="mx-auto w-20 h-20 bg-indigo-500/20 rounded-full flex items-center justify-center text-indigo-400 mb-2">
                    <Globe size={40} />
                  </div>
                  <h2 className="text-2xl font-bold text-white">خريطة الطريق</h2>
                  <p className="text-slate-400 text-sm">رحلتك نحو الحرية مقسمة إلى محطات رئيسية.</p>
                </div>
                <div className="absolute top-0 left-0 w-full h-full opacity-10">
                  <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-indigo-500 via-transparent to-transparent" />
                </div>
              </div>
              
              {/* Visual Path */}
              <div className="relative px-4 py-10">
                {/* Background Line */}
                <div className="absolute top-0 bottom-0 right-12 w-1 bg-slate-800 rounded-full overflow-hidden">
                  {/* Progress Line */}
                  <motion.div 
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.min((days / 365) * 100, 100)}%` }}
                    className="w-full bg-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.8)]"
                  />
                </div>
                
                <div className="space-y-12 relative">
                  {[
                    { title: 'البداية الصادقة', days: 0, desc: 'اتخاذ القرار الشجاع بالتوقف.', icon: Zap },
                    { title: 'مرحلة الانسحاب', days: 7, desc: 'تجاوز أصعب الأيام الأولى.', icon: Moon },
                    { title: 'استعادة التوازن', days: 30, desc: 'بدء عودة الدوبامين لمستوياته الطبيعية.', icon: Heart },
                    { title: 'بناء العادات', days: 90, desc: 'التعافي يصبح جزءاً من نمط حياتك.', icon: Shield },
                    { title: 'الحرية الكاملة', days: 365, desc: 'الانتصار النهائي والتحول الجذري.', icon: Crown },
                  ].map((milestone, i) => {
                    const isReached = days >= milestone.days && startDate;
                    const isNext = !isReached && (i === 0 || days >= [0, 7, 30, 90, 365][i-1]);

                    return (
                      <div key={i} className={`flex items-start gap-6 mr-4 group p-4 rounded-3xl transition-all duration-700 ${
                        isReached ? 'bg-indigo-500/10 border border-indigo-500/20 shadow-[0_0_20px_rgba(79,70,229,0.05)]' : 'border border-transparent'
                      }`}>
                        <div className={`relative z-10 w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-700 ${
                          isReached 
                            ? 'bg-indigo-600 text-white shadow-[0_0_30px_rgba(79,70,229,0.6)] border-2 border-indigo-400/50' 
                            : isNext 
                              ? 'bg-slate-800 border-2 border-indigo-500 text-indigo-400 animate-pulse shadow-[0_0_15px_rgba(79,70,229,0.3)]' 
                              : 'bg-slate-900 border border-slate-800 text-slate-700'
                        }`}>
                          {/* Inner Glow for Reached */}
                          {isReached && (
                            <div className="absolute inset-0 rounded-2xl bg-white/10 animate-pulse" />
                          )}
                          
                          <milestone.icon size={24} className={`relative z-10 ${isReached ? 'drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]' : ''}`} />
                          
                          {isReached && (
                            <div className="absolute -top-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full border-2 border-[#0F172A] flex items-center justify-center z-20 shadow-lg">
                              <CheckCircle2 size={14} className="text-white" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 pt-1">
                          <h4 className={`font-bold text-lg transition-colors duration-500 ${isReached ? 'text-white' : 'text-slate-500'}`}>
                            {milestone.title}
                            {isReached && <span className="mr-2 text-[10px] text-emerald-400 font-normal">تم الإنجاز</span>}
                          </h4>
                          <p className={`text-xs mt-1 leading-relaxed transition-colors duration-500 ${isReached ? 'text-slate-300' : 'text-slate-500'}`}>{milestone.desc}</p>
                          <div className="mt-2 flex items-center gap-2">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition-all duration-500 ${
                              isReached 
                                ? 'bg-indigo-500 text-white shadow-sm' 
                                : 'bg-slate-800 text-slate-600'
                            }`}>
                              {milestone.days} يوماً
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'community' && (
            <motion.div
              key="community"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-[2.5rem] text-center space-y-4">
                <div className="mx-auto w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center text-emerald-400">
                  <Users size={40} />
                </div>
                <h2 className="text-2xl font-bold text-white">مجتمع الأبطال</h2>
                <p className="text-slate-400">شارك رحلتك، ألهم غيرك، وكن جزءاً من التغيير.</p>
              </div>

              {/* Add Post Input */}
              <div className="bg-slate-800/30 border border-slate-700 p-4 rounded-3xl space-y-3 relative">
                <textarea 
                  value={newPostText}
                  onChange={(e) => {
                    setNewPostText(e.target.value);
                    setModerationError(null);
                  }}
                  placeholder="بماذا تفكر اليوم؟ شاركنا نجاحك..."
                  className="w-full bg-transparent border-none focus:ring-0 text-white placeholder-slate-500 resize-none h-20 text-sm"
                  disabled={isModerating}
                />
                
                {moderationError && (
                  <motion.div 
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 text-red-400 text-[10px] font-bold px-2"
                  >
                    <AlertCircle size={12} />
                    {moderationError}
                  </motion.div>
                )}

                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    {isModerating && (
                      <div className="flex items-center gap-2 text-indigo-400 text-[10px] font-bold">
                        <RefreshCcw size={12} className="animate-spin" />
                        جاري فحص المنشور...
                      </div>
                    )}
                  </div>
                  <button 
                    onClick={handleAddPost}
                    disabled={!newPostText.trim() || isModerating}
                    className="bg-emerald-600 disabled:opacity-50 text-white px-6 py-2 rounded-xl font-bold text-xs transition-all active:scale-95 flex items-center gap-2"
                  >
                    {isModerating ? 'جاري الفحص...' : 'نشر التحديث'}
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {posts.length === 0 ? (
                  <div className="text-center py-12 space-y-3">
                    <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center mx-auto text-slate-600">
                      <MessageCircle size={24} />
                    </div>
                    <p className="text-slate-500 text-sm">لا توجد منشورات بعد. كن أول من يشارك!</p>
                  </div>
                ) : (
                  posts.map((post: any) => (
                    <motion.div 
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      key={post.id} 
                      className="bg-slate-800/30 border border-slate-700 p-6 rounded-3xl space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center bg-indigo-500/20 text-indigo-400">
                            {post.authorPhoto ? (
                              <img src={post.authorPhoto} alt={post.authorName} className="w-full h-full object-cover" />
                            ) : (
                              <User size={16} />
                            )}
                          </div>
                          <span className="font-bold text-sm text-white">
                            {post.authorName || post.user}
                          </span>
                        </div>
                        {post.authorId === auth.currentUser?.uid && (
                          <button 
                            onClick={() => handleDeletePost(post.id)}
                            className="text-slate-500 hover:text-red-400 transition-colors p-1"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <p className="text-slate-300 text-sm leading-relaxed">{post.content || post.text}</p>
                      <div className="flex items-center gap-4 text-slate-500">
                        <button 
                          onClick={() => handleLikePost(post.id)}
                          className="flex items-center gap-1 text-[10px] hover:text-red-400 transition-colors"
                        >
                          <Heart size={14} className={post.likes?.includes(auth.currentUser?.uid) ? 'fill-red-400 text-red-400' : ''} /> {post.likes?.length || 0}
                        </button>
                        <button className="flex items-center gap-1 text-[10px] hover:text-indigo-400 transition-colors">
                          <MessageCircle size={14} /> تعليق
                        </button>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'ai-assistant' && (
            <motion.div
              key="ai-assistant"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="flex flex-col h-[calc(100vh-280px)] space-y-4"
            >
              <div className="bg-indigo-500/10 border border-indigo-500/20 p-6 rounded-[2.5rem] text-center space-y-2">
                <div className="mx-auto w-16 h-16 bg-indigo-500/20 rounded-full flex items-center justify-center text-indigo-400">
                  <Sparkles size={32} />
                </div>
                <h2 className="text-xl font-bold text-white">مدرس التعافي الذكي</h2>
                <p className="text-slate-400 text-xs">خبير في التعافي من الإدمان والعادات السيئة. اسألني عن أي شيء يخص رحلتك.</p>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 px-2 scrollbar-hide">
                {aiMessages.length === 0 && (
                  <div className="text-center py-10 text-slate-500 text-sm italic">
                    ابدأ المحادثة الآن.. اسألني عن أي شيء يخص التعافي.
                  </div>
                )}
                {aiMessages.map((msg) => (
                  <div 
                    key={msg.id} 
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[80%] p-4 rounded-3xl text-sm leading-relaxed ${
                      msg.role === 'user' 
                        ? 'bg-indigo-600 text-white rounded-tr-none' 
                        : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-tl-none'
                    }`}>
                      {msg.text}
                    </div>
                  </div>
                ))}
                {isAiTyping && (
                  <div className="flex justify-start">
                    <div className="bg-slate-800 p-4 rounded-3xl rounded-tl-none border border-slate-700 flex gap-1">
                      <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1 }} className="w-1.5 h-1.5 bg-indigo-400 rounded-full" />
                      <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-1.5 h-1.5 bg-indigo-400 rounded-full" />
                      <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-1.5 h-1.5 bg-indigo-400 rounded-full" />
                    </div>
                  </div>
                )}
              </div>

              <div className="relative mt-auto">
                <input 
                  type="text" 
                  value={newAiMessage}
                  onChange={(e) => setNewAiMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendAiMessage()}
                  placeholder="اكتب رسالتك هنا..."
                  className="w-full bg-slate-800/50 border border-slate-700 text-white p-5 pr-14 rounded-3xl focus:outline-none focus:border-indigo-500 transition-all text-sm"
                />
                <button 
                  onClick={handleSendAiMessage}
                  disabled={isAiTyping || !newAiMessage.trim()}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-indigo-600 rounded-2xl flex items-center justify-center text-white active:scale-90 transition-transform disabled:opacity-50"
                >
                  <ChevronRight size={20} className="rotate-180" />
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'work' && (
            <motion.div
              key="work"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="space-y-6"
            >
              <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-[2.5rem] text-center space-y-4">
                <div className="mx-auto w-20 h-20 bg-amber-500/20 rounded-full flex items-center justify-center text-amber-400">
                  <Briefcase size={40} />
                </div>
                <h2 className="text-2xl font-bold text-white">خطة العمل</h2>
                <p className="text-slate-400">نظم يومك وحافظ على إنتاجيتك لتجنب الفراغ المحفز للانتكاس.</p>
              </div>

              <div className="grid gap-4">
                {[
                  { task: 'ممارسة الرياضة الصباحية', time: '07:00 ص' },
                  { task: 'قراءة كتاب لمدة 30 دقيقة', time: '01:00 م' },
                  { task: 'جلسة تأمل واسترخاء', time: '09:00 م' },
                ].map((item, i) => (
                  <div key={i} className="bg-slate-800/30 border border-slate-700 p-5 rounded-3xl flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-6 h-6 border-2 border-indigo-500 rounded-lg" />
                      <span className="font-bold text-sm text-white">{item.task}</span>
                    </div>
                    <div className="flex items-center gap-1 text-slate-500 text-[10px]">
                      <Clock size={12} /> {item.time}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="space-y-6"
            >
              <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-[2.5rem] text-center space-y-4">
                <div className="relative mx-auto w-24 h-24">
                  <div className="w-full h-full bg-slate-800 rounded-[2rem] border-2 border-indigo-500/30 flex items-center justify-center overflow-hidden">
                    {user?.photo ? (
                      <img src={user.photo} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <User size={40} className="text-slate-600" />
                    )}
                  </div>
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-white">{user?.name} {user?.surname}</h2>
                  <p className="text-indigo-400 text-sm">بطل في رحلة التعافي</p>
                </div>
              </div>

              <div className="bg-slate-800/30 border border-slate-700 rounded-[2.5rem] overflow-hidden">
                <div className="p-6 border-b border-slate-700/50 flex justify-between items-center">
                  <h3 className="font-bold text-white flex items-center gap-2">
                    <LayoutGrid size={18} className="text-indigo-400" />
                    بياناتي الشخصية
                  </h3>
                  {!isEditingProfile ? (
                    <button 
                      onClick={() => {
                        setEditProfileData({
                          name: user?.name || '',
                          surname: user?.surname || '',
                          age: user?.age || ''
                        });
                        setIsEditingProfile(true);
                      }}
                      className="text-xs text-indigo-400 font-bold hover:text-indigo-300 transition-colors"
                    >
                      تعديل
                    </button>
                  ) : (
                    <div className="flex gap-3">
                      <button 
                        onClick={handleUpdateProfile}
                        className="text-xs text-emerald-400 font-bold hover:text-emerald-300 transition-colors"
                      >
                        حفظ
                      </button>
                      <button 
                        onClick={() => setIsEditingProfile(false)}
                        className="text-xs text-slate-500 font-bold hover:text-slate-400 transition-colors"
                      >
                        إلغاء
                      </button>
                    </div>
                  )}
                </div>
                <div className="p-6 space-y-4">
                  {isEditingProfile ? (
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 mr-2">الاسم</label>
                        <input 
                          type="text"
                          maxLength={15}
                          value={editProfileData.name}
                          onChange={(e) => setEditProfileData({...editProfileData, name: e.target.value})}
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-3 px-4 text-white text-sm focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 mr-2">اللقب</label>
                        <input 
                          type="text"
                          maxLength={15}
                          value={editProfileData.surname}
                          onChange={(e) => setEditProfileData({...editProfileData, surname: e.target.value})}
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-3 px-4 text-white text-sm focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 mr-2">العمر</label>
                        <input 
                          type="number"
                          value={editProfileData.age}
                          onChange={(e) => setEditProfileData({...editProfileData, age: e.target.value})}
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-3 px-4 text-white text-sm focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between items-center p-4 bg-slate-900/40 rounded-2xl">
                        <span className="text-slate-400 text-sm">الاسم</span>
                        <span className="text-white font-bold">{user?.name}</span>
                      </div>
                      <div className="flex justify-between items-center p-4 bg-slate-900/40 rounded-2xl">
                        <span className="text-slate-400 text-sm">اللقب</span>
                        <span className="text-white font-bold">{user?.surname}</span>
                      </div>
                      <div className="flex justify-between items-center p-4 bg-slate-900/40 rounded-2xl">
                        <span className="text-slate-400 text-sm">العمر</span>
                        <span className="text-white font-bold">{user?.age} سنة</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="bg-red-500/10 border border-red-500/20 p-6 rounded-[2.5rem] space-y-3">
                <div className="flex items-center gap-3 text-red-400">
                  <AlertCircle size={20} />
                  <h3 className="font-bold">تنبيه هام جداً</h3>
                </div>
                <p className="text-slate-400 text-xs leading-relaxed font-medium">
                  نظام التطبيق يعتمد على الخصوصية التامة. إذا قمت بتسجيل الخروج، فلن تتمكن من العودة إلى هذا الحساب مرة أخرى وسيتم فقدان تقدمك. سيتعين عليك إنشاء حساب جديد تماماً.
                </p>
              </div>

              <button 
                onClick={handleLogout}
                className="w-full bg-red-600/10 border border-red-600/20 text-red-500 py-5 rounded-3xl font-bold flex items-center justify-center gap-2 hover:bg-red-600/20 transition-all"
              >
                <LogOut size={20} />
                تسجيل الخروج (حذف الجلسة)
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* SOS Floating Button */}
      <button 
        onClick={() => setShowSOS(true)}
        className="fixed bottom-28 left-6 w-16 h-16 bg-red-600 rounded-full flex items-center justify-center text-white shadow-2xl shadow-red-900/40 z-30 active:scale-90 transition-transform"
      >
        <Shield size={32} />
      </button>

      {/* Bottom Nav */}
      <nav className="fixed bottom-6 left-6 right-6 h-20 bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-[2rem] flex items-center justify-around px-4 z-40 shadow-2xl">
        {[
          { id: 'journey', icon: Compass, label: 'الرحلة' },
          { id: 'map', icon: Map, label: 'الخريطة' },
          { id: 'community', icon: MessageCircle, label: 'المجتمع' },
          { id: 'ai-assistant', icon: Sparkles, label: 'المساعد' },
          { id: 'work', icon: Briefcase, label: 'العمل' },
          { id: 'profile', icon: User, label: 'أنا' },
        ].map((tab) => (
          <button 
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-col items-center gap-1 transition-all ${
              activeTab === tab.id ? 'text-indigo-400 scale-110' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <tab.icon size={24} strokeWidth={activeTab === tab.id ? 2.5 : 2} />
            <span className="text-[10px] font-bold">{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Reset Confirm Modal */}
      <AnimatePresence>
        {showResetConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-[110] flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-[3rem] p-10 text-center space-y-8"
            >
              <div className="mx-auto w-20 h-20 bg-red-600/20 rounded-full flex items-center justify-center text-red-500">
                <RefreshCcw size={32} />
              </div>
              
              <div className="space-y-2">
                <h2 className="text-2xl font-black text-white">تأكيد التصفير</h2>
                <p className="text-slate-400 text-sm">هل أنت متأكد من تصفير العداد؟ ستبدأ رحلتك من جديد من الصفر.</p>
              </div>

              <div className="grid gap-3">
                <button 
                  onClick={confirmReset}
                  className="w-full bg-red-600 text-white py-4 rounded-2xl font-bold"
                >
                  نعم، تصفير العداد
                </button>
                <button 
                  onClick={() => setShowResetConfirm(false)}
                  className="w-full bg-slate-800 text-white py-4 rounded-2xl font-bold"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SOS Modal */}
      <AnimatePresence>
        {showSOS && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-[100] flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-[3rem] p-8 text-center space-y-6 overflow-hidden relative"
            >
              <AnimatePresence mode="wait">
                {sosMode === 'menu' && (
                  <motion.div
                    key="menu"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="space-y-8"
                  >
                    <div className="mx-auto w-24 h-24 bg-red-600/20 rounded-full flex items-center justify-center text-red-500">
                      <Shield size={48} />
                    </div>
                    
                    <div className="space-y-2">
                      <h2 className="text-3xl font-black text-white">مساحة الأمان</h2>
                      <p className="text-slate-400">توقف لثانية. خذ نفساً عميقاً. نحن معك في هذه اللحظة الصعبة.</p>
                    </div>

                    <div className="grid gap-4">
                      <button 
                        onClick={() => setSosMode('reminders')}
                        className="w-full bg-indigo-600 text-white py-5 rounded-2xl font-bold text-lg shadow-xl shadow-indigo-900/20 flex items-center justify-center gap-3"
                      >
                        <Lightbulb size={24} />
                        رسائل تذكيرية للطوارئ
                      </button>
                      <button 
                        onClick={() => setSosMode('breathing')}
                        className="w-full bg-slate-800 text-white py-5 rounded-2xl font-bold flex items-center justify-center gap-3"
                      >
                        <Wind size={24} />
                        تمارين احتواء الرغبة
                      </button>
                    </div>

                    <button 
                      onClick={() => setShowSOS(false)}
                      className="text-slate-500 font-bold text-sm hover:text-white transition-colors"
                    >
                      إغلاق، أنا بخير الآن
                    </button>
                  </motion.div>
                )}

                {sosMode === 'breathing' && (
                  <motion.div
                    key="breathing"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="space-y-8 py-4"
                  >
                    <div className="space-y-2">
                      <h3 className="text-2xl font-bold text-white">تمرين التنفس (4-7-8)</h3>
                      <p className="text-slate-400 text-sm">اتبع الدائرة للهدوء والتركيز.</p>
                    </div>

                    <div className="relative flex items-center justify-center py-10">
                      <motion.div 
                        animate={{ 
                          scale: [1, 1.5, 1.5, 1],
                        }}
                        transition={{ 
                          duration: 19, 
                          repeat: Infinity,
                          times: [0, 4/19, 11/19, 1]
                        }}
                        className="w-32 h-32 bg-indigo-500/30 rounded-full border-4 border-indigo-500 flex items-center justify-center"
                      >
                        <motion.span
                          animate={{
                            opacity: [1, 1, 1, 1]
                          }}
                          className="text-white font-bold text-xl"
                        >
                          <BreathingText />
                        </motion.span>
                      </motion.div>
                    </div>

                    <button 
                      onClick={() => setSosMode('menu')}
                      className="w-full bg-slate-800 text-white py-4 rounded-2xl font-bold"
                    >
                      عودة للقائمة
                    </button>
                  </motion.div>
                )}

                {sosMode === 'reminders' && (
                  <motion.div
                    key="reminders"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    className="space-y-6"
                  >
                    <div className="space-y-2">
                      <h3 className="text-2xl font-bold text-white">لماذا بدأت؟</h3>
                      <p className="text-slate-400 text-sm">تذكر هذه الحقائق قبل أن تتخذ أي قرار.</p>
                    </div>

                    <div className="space-y-3 text-right">
                      {[
                        { text: 'الرغبة الملحة ستختفي خلال 15 دقيقة سواء استسلمت أم لا.', icon: Clock },
                        { text: 'أنت الآن أقوى مما كنت عليه في اليوم الأول.', icon: Shield },
                        { text: 'فكر في شعور الندم الذي سيتبع الاستسلام، مقابل شعور الفخر بالانتصار.', icon: Star },
                        { text: 'حياتك وصحتك تستحق هذا العناء.', icon: Heart },
                      ].map((reminder, i) => (
                        <div key={i} className="bg-slate-800/50 p-4 rounded-2xl flex items-start gap-3 border border-slate-700/50">
                          <div className="mt-1 text-indigo-400">
                            <reminder.icon size={18} />
                          </div>
                          <p className="text-slate-200 text-sm leading-relaxed flex-1">{reminder.text}</p>
                        </div>
                      ))}
                    </div>

                    <button 
                      onClick={() => setSosMode('menu')}
                      className="w-full bg-slate-800 text-white py-4 rounded-2xl font-bold"
                    >
                      عودة للقائمة
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )}
</AnimatePresence>

      <style dangerouslySetInnerHTML={{ __html: `
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&display=swap');
        body { font-family: 'IBM Plex Sans Arabic', sans-serif; }
      `}} />
      </div>
    </ErrorBoundary>
  );
}
