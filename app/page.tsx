"use client";

import { useState, useRef, useEffect } from "react";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createClient } from "@supabase/supabase-js"; // Supabaseを使うための道具
import { Send, Bot, User, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

// ★Supabaseの準備（ここが新しい！）
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function Home() {
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // ★画面が開いたときに、過去の会話をSupabaseから持ってくる！
  useEffect(() => {
    const fetchHistory = async () => {
      const { data, error } = await supabase
        .from("messages") // messagesテーブルから
        .select("*")      // 全部取ってくる
        .order("created_at", { ascending: true }); // 古い順に並べる

      if (error) {
        console.error("読み込みエラー:", error);
      } else if (data) {
        // 取得したデータを画面用の形式に変換してセット
        setMessages(data.map((msg) => ({ role: msg.role, text: msg.text })));
      }
    };

    fetchHistory();
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMessage = input;
    setInput("");
    setIsLoading(true);

    // 1. ユーザーのメッセージを画面に表示
    setMessages((prev) => [...prev, { role: "user", text: userMessage }]);

    try {
      // ★Supabaseに保存（ユーザーのメッセージ）
      await supabase.from("messages").insert({ role: "user", text: userMessage });

      // 2. AIに送信
      const genAI = new GoogleGenerativeAI(process.env.NEXT_PUBLIC_GEMINI_API_KEY || "");
      const model = genAI.getGenerativeModel({ model: "models/gemini-flash-latest" });
      
      const result = await model.generateContent(userMessage);
      const response = result.response.text();

      // 3. AIの返事を画面に表示
      setMessages((prev) => [...prev, { role: "model", text: response }]);

      // ★Supabaseに保存（AIのメッセージ）
      await supabase.from("messages").insert({ role: "model", text: response });

    } catch (error) {
      console.error("Error:", error);
      setMessages((prev) => [
        ...prev,
        { role: "model", text: "すみません、エラーが発生しました。" },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-950 items-center justify-center p-4">
      <Card className="w-full max-w-2xl h-[80vh] flex flex-col shadow-2xl border-gray-800 bg-gray-900 text-white">
        <CardHeader className="border-b border-gray-800 flex flex-row items-center gap-3">
          <div className="p-2 bg-blue-600 rounded-lg">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <CardTitle className="text-xl font-bold">AI Chat Pro (Database版)</CardTitle>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !isLoading && (
            <div className="text-center text-gray-500 mt-10">
              まだ会話はありません。話しかけてみましょう！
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
          {isLoading && (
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
              onKeyDown={handleKeyPress}
              disabled={isLoading}
              className="bg-gray-800 border-gray-700 text-white placeholder:text-gray-500 focus-visible:ring-blue-600"
            />
            <Button 
              onClick={sendMessage} 
              disabled={isLoading || !input.trim()}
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