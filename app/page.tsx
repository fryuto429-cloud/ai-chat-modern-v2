"use client";

import { useState, useEffect, useRef } from "react";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createClient } from "@supabase/supabase-js";
import { Send, Bot, User, Sparkles, LogOut, Mic, Volume2, StopCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

// Supabaseの設定
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const [messages, setMessages] = useState<{ role: string; text: string }[]>([]);
  const [input, setInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 音声用のステート
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // 1. ログイン監視
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  // 2. 履歴読み込み
  useEffect(() => {
    if (!session) return;
    const fetchHistory = async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: true });

      if (data) {
        setMessages(data.map((msg) => ({ role: msg.role, text: msg.text })));
      }
    };
    fetchHistory();
  }, [session]);

  // スクロール
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ▼ 音声合成（AIが喋る）
  const speakText = (text: string) => {
    if (!window.speechSynthesis) return;
    // 喋っている途中なら止める
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ja-JP"; // 日本語
    utterance.rate = 1.2;     // 少し早口でテンポよく
    utterance.pitch = 1.0;    // 普通の高さ

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  // ▼ 音声認識（マイク入力）
  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("このブラウザは音声認識に対応していません😢");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "ja-JP";
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript); // 入力欄に文字を入れる
      // 自動送信したい場合はここで sendMessage() を呼ぶ手もあり
    };

    recognition.start();
  };

  // ▼ 喋るのを止めるボタン用
  const stopSpeaking = () => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  // ▼ ログイン・登録・ログアウト
  const handleLogin = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
    setLoading(false);
  };
  const handleSignUp = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) alert(error.message);
    else alert("登録成功！ログインしてください。");
    setLoading(false);
  };
  const handleLogout = async () => {
    await supabase.auth.signOut();
    setMessages([]);
  };

  // ▼ メッセージ送信
  const sendMessage = async () => {
    if (!input.trim() || !session) return;
    const userMessage = input;
    setInput("");
    setIsChatLoading(true);
    setMessages((prev) => [...prev, { role: "user", text: userMessage }]);

    try {
      await supabase.from("messages").insert({ role: "user", text: userMessage, user_id: session.user.id });

      const genAI = new GoogleGenerativeAI(process.env.NEXT_PUBLIC_GEMINI_API_KEY || "");
      const model = genAI.getGenerativeModel({
        model: "gemini-flash-latest",
        systemInstruction: `
          あなたはプロのパーソナルトレーナー兼栄養士です。
          以下のルールを守ってユーザーをサポートしてください。
          1. ユーザーは30代の男性ビジネスマン、お酒好きです。
          2. 厳しいだけでなく、時には共感し、褒めて伸ばすスタイルで会話してください。
          3. 会話は短くテンポよく、話し言葉で、3行程度で返してください。
          4. 読み上げられることを想定して、記号やURLは控えめにしてください。
        `,
      });

      const cleanHistory = messages
        .filter(msg => msg.text.trim() !== "")
        .map((msg) => ({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.text }],
        }));
      if (cleanHistory.length > 0 && cleanHistory[0].role === "model") cleanHistory.shift();

      const chat = model.startChat({ history: cleanHistory });
      const result = await chat.sendMessage(userMessage);
      const response = result.response.text();

      setMessages((prev) => [...prev, { role: "model", text: response }]);
      await supabase.from("messages").insert({ role: "model", text: response, user_id: session.user.id });

      // ★ここで喋らせる！
      speakText(response);

    } catch (error) {
      console.error("Error:", error);
      setMessages((prev) => [...prev, { role: "model", text: "エラーが発生しました。" }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  if (!session) {
    // ログイン画面（変更なし）
    return (
      <div className="flex min-h-screen bg-gray-950 items-center justify-center p-4">
        <Card className="w-full max-w-md bg-gray-900 border-gray-800 text-white">
          <CardHeader>
            <CardTitle className="text-center text-xl font-bold flex items-center justify-center gap-2">
              <Sparkles className="text-green-500" />
              My Diet Coach ログイン
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm text-gray-400">Email</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="bg-gray-800 border-gray-700 text-white mt-1" />
            </div>
            <div>
              <label className="text-sm text-gray-400">Password</label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="bg-gray-800 border-gray-700 text-white mt-1" />
            </div>
            <div className="flex flex-col gap-3 pt-4">
              <Button onClick={handleLogin} disabled={loading} className="w-full bg-green-600 hover:bg-green-700">ログイン</Button>
              <Button onClick={handleSignUp} disabled={loading} variant="outline" className="w-full border-gray-700 text-gray-900 bg-white hover:bg-gray-100">新規登録</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-950 items-center justify-center p-4">
      <Card className="w-full max-w-2xl h-[80vh] flex flex-col shadow-2xl border-gray-800 bg-gray-900 text-white">
        <CardHeader className="border-b border-gray-800 flex flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-600 rounded-lg">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <CardTitle className="text-xl font-bold">My Diet Coach (Voice🎙️)</CardTitle>
          </div>
          <div className="flex gap-2">
             {/* 喋るのを止めるボタン */}
             {isSpeaking && (
              <Button onClick={stopSpeaking} variant="ghost" size="icon" className="text-red-400 animate-pulse">
                <StopCircle size={24} />
              </Button>
            )}
            <Button onClick={handleLogout} variant="ghost" size="icon" className="text-gray-400">
              <LogOut size={20} />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !isChatLoading && (
            <div className="text-center text-gray-500 mt-10">
              マイクボタンを押して話しかけてください🎙️<br/>
              <span className="text-sm">（トレーナーが声で返事をします！）</span>
            </div>
          )}
          {messages.map((msg, index) => (
            <div key={index} className={`flex items-start gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${msg.role === "user" ? "bg-white text-black" : "bg-green-600 text-white"}`}>
                {msg.role === "user" ? <User size={18} /> : <Bot size={18} />}
              </div>
              <div className={`p-3 rounded-2xl max-w-[80%] leading-relaxed ${msg.role === "user" ? "bg-white text-gray-900 rounded-tr-none" : "bg-gray-800 text-gray-100 rounded-tl-none border border-gray-700"}`}>
                {msg.text}
                {/* AIのメッセージの横に「読み上げボタン」を表示 */}
                {msg.role === "model" && (
                  <button onClick={() => speakText(msg.text)} className="ml-2 text-gray-400 hover:text-white align-middle">
                    <Volume2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
          {isChatLoading && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-green-600 flex items-center justify-center">
                <Bot size={18} className="text-white animate-pulse" />
              </div>
              <div className="p-3 rounded-2xl bg-gray-800 text-gray-400 rounded-tl-none border border-gray-700">
                聞いています...👂
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </CardContent>

        <CardFooter className="p-4 border-t border-gray-800 bg-gray-900">
          <div className="flex w-full items-center gap-2">
            {/* ★ここが新機能！マイクボタン */}
            <Button 
              onClick={startListening} 
              variant={isListening ? "destructive" : "secondary"} // 聞いてる時は赤くする
              className={`rounded-full w-12 h-12 flex items-center justify-center ${isListening ? "animate-pulse" : ""}`}
            >
              <Mic size={20} />
            </Button>

            <Input
              placeholder={isListening ? "聞いています..." : "メッセージを入力..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
              disabled={isChatLoading}
              className="bg-gray-800 border-gray-700 text-white focus-visible:ring-green-600"
            />
            <Button onClick={sendMessage} disabled={isChatLoading || !input.trim()} className="bg-green-600 hover:bg-green-700 text-white">
              <Send size={18} />
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}