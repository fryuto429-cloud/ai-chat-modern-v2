"use client";

import { useState, useEffect, useRef } from "react";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createClient } from "@supabase/supabase-js";
import { Send, Bot, User, Sparkles, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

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

  // 2. 過去の会話読み込み（★ここが変わった！自分のIDで絞り込み）
  useEffect(() => {
    if (!session) return;

    const fetchHistory = async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("user_id", session.user.id) // ★自分のIDと一致するものだけ！
        .order("created_at", { ascending: true });

      if (data) {
        setMessages(data.map((msg) => ({ role: msg.role, text: msg.text })));
      }
    };
    fetchHistory();
  }, [session]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // ▼ ログイン・登録・ログアウト処理
  const handleLogin = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
    setLoading(false);
  };

  const handleSignUp = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) {
      alert(error.message);
    } else {
      alert("登録成功！ログインボタンを押してください！");
    }
    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setMessages([]);
  };

  // ▼ メッセージ送信（★ここが変わった！送信時にIDを付ける）
  const sendMessage = async () => {
    if (!input.trim() || !session) return; // ログインしてないと送れない

    const userMessage = input;
    setInput("");
    setIsChatLoading(true);

    setMessages((prev) => [...prev, { role: "user", text: userMessage }]);

    try {
      // ★ユーザーのメッセージに名札（user_id）を付けて保存
      await supabase.from("messages").insert({ 
        role: "user", 
        text: userMessage,
        user_id: session.user.id 
      });

      const genAI = new GoogleGenerativeAI(process.env.NEXT_PUBLIC_GEMINI_API_KEY || "");
      const model = genAI.getGenerativeModel({ model: "models/gemini-flash-latest" });
      const result = await model.generateContent(userMessage);
      const response = result.response.text();

      setMessages((prev) => [...prev, { role: "model", text: response }]);

      // ★AIの返事にも「あなたのための返事」として名札を付けて保存
      await supabase.from("messages").insert({ 
        role: "model", 
        text: response,
        user_id: session.user.id 
      });

    } catch (error) {
      console.error("Error:", error);
      setMessages((prev) => [...prev, { role: "model", text: "エラーが発生しました。" }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // ----------------------------------------------------
  // ▼ 画面表示（前回と同じ）
  // ----------------------------------------------------
  
  if (!session) {
    return (
      <div className="flex min-h-screen bg-gray-950 items-center justify-center p-4">
        <Card className="w-full max-w-md bg-gray-900 border-gray-800 text-white">
          <CardHeader>
            <CardTitle className="text-center text-xl font-bold flex items-center justify-center gap-2">
              <Sparkles className="text-blue-500" />
              AI Chat Pro ログイン
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm text-gray-400">Email</label>
              <Input 
                type="email" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)}
                className="bg-gray-800 border-gray-700 text-white mt-1"
                placeholder="sample@example.com"
              />
            </div>
            <div>
              <label className="text-sm text-gray-400">Password</label>
              <Input 
                type="password" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)}
                className="bg-gray-800 border-gray-700 text-white mt-1"
                placeholder="6文字以上で入力"
              />
            </div>
            <div className="flex flex-col gap-3 pt-4">
              <Button onClick={handleLogin} disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700">
                {loading ? "処理中..." : "ログイン"}
              </Button>
              <Button onClick={handleSignUp} disabled={loading} variant="outline" className="w-full border-gray-700 text-gray-900 bg-white hover:bg-gray-100">
                新規登録する
              </Button>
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
            <div className="p-2 bg-blue-600 rounded-lg">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <CardTitle className="text-xl font-bold">AI Chat Pro (Private)</CardTitle>
          </div>
          <Button onClick={handleLogout} variant="ghost" size="icon" className="text-gray-400 hover:text-white hover:bg-gray-800">
            <LogOut size={20} />
          </Button>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !isChatLoading && (
            <div className="text-center text-gray-500 mt-10">
              まだ会話はありません。<br/>
              <span className="text-sm">（ここはあなただけの秘密の部屋です🔒）</span>
            </div>
          )}
          {messages.map((msg, index) => (
            <div
              key={index}
              className={`flex items-start gap-3 ${
                msg.role === "user" ? "flex-row-reverse" : "flex-row"
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  msg.role === "user" ? "bg-white text-black" : "bg-blue-600 text-white"
                }`}
              >
                {msg.role === "user" ? <User size={18} /> : <Bot size={18} />}
              </div>
              <div
                className={`p-3 rounded-2xl max-w-[80%] leading-relaxed ${
                  msg.role === "user"
                    ? "bg-white text-gray-900 rounded-tr-none"
                    : "bg-gray-800 text-gray-100 rounded-tl-none border border-gray-700"
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {isChatLoading && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center">
                <Bot size={18} className="text-white animate-pulse" />
              </div>
              <div className="p-3 rounded-2xl bg-gray-800 text-gray-400 rounded-tl-none border border-gray-700">
                AIが考え中...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </CardContent>

        <CardFooter className="p-4 border-t border-gray-800 bg-gray-900">
          <div className="flex w-full items-center gap-2">
            <Input
              placeholder="メッセージを入力..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
              disabled={isChatLoading}
              className="bg-gray-800 border-gray-700 text-white placeholder:text-gray-500 focus-visible:ring-blue-600"
            />
            <Button 
              onClick={sendMessage} 
              disabled={isChatLoading || !input.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Send size={18} />
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}