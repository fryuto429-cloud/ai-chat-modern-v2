"use client";

import { useState, useRef, useEffect } from "react";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Send, Bot, User, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function Home() {
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([
    { role: "model", text: "こんにちは！私は最新のAIアシスタントです。何かお手伝いしましょうか？" },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // 自動スクロール用の参照
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // メッセージが増えたら自動で一番下までスクロール
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim()) return;

    // 1. ユーザーのメッセージを画面に追加
    const userMessage = input;
    setMessages((prev) => [...prev, { role: "user", text: userMessage }]);
    setInput("");
    setIsLoading(true);

    try {
      // 2. APIキーの準備
      const genAI = new GoogleGenerativeAI(process.env.NEXT_PUBLIC_GEMINI_API_KEY || "");
      
      // ★モデル設定（ここ重要！昨日動いた安定版を使います）
      // models/ をつけて、昨日成功した名前を指定します
const model = genAI.getGenerativeModel({ model: "models/gemini-flash-latest" });

      // 3. AIに送信
      const result = await model.generateContent(userMessage);
      const response = result.response.text();

      // 4. AIの返事を画面に追加
      setMessages((prev) => [...prev, { role: "model", text: response }]);
    } catch (error) {
      console.error("Error:", error);
      setMessages((prev) => [
        ...prev,
        { role: "model", text: "すみません、エラーが発生しました。もう一度試してみてください。" },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // エンターキーで送信できるようにする
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-950 items-center justify-center p-4">
      {/* チャット全体のカード */}
      <Card className="w-full max-w-2xl h-[80vh] flex flex-col shadow-2xl border-gray-800 bg-gray-900 text-white">
        
        {/* ヘッダー部分 */}
        <CardHeader className="border-b border-gray-800 flex flex-row items-center gap-3">
          <div className="p-2 bg-blue-600 rounded-lg">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <CardTitle className="text-xl font-bold">AI Chat Pro</CardTitle>
        </CardHeader>

        {/* メッセージ表示エリア（スクロール可能） */}
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, index) => (
            <div
              key={index}
              className={`flex items-start gap-3 ${
                msg.role === "user" ? "flex-row-reverse" : "flex-row"
              }`}
            >
              {/* アイコン */}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  msg.role === "user" ? "bg-white text-black" : "bg-blue-600 text-white"
                }`}
              >
                {msg.role === "user" ? <User size={18} /> : <Bot size={18} />}
              </div>

              {/* フキダシ */}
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
          {/* ローディング中の表示 */}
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

        {/* 入力エリア（フッター） */}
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