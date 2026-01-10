"use client";

import { useState, useEffect, useRef } from "react";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createClient } from "@supabase/supabase-js";
import { Send, Bot, User, Sparkles, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

// Supabaseの設定
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function Home() {
  // ユーザー情報の管理
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // チャットの管理
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([]);
  const [input, setInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 1. ログイン状態の監視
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

  // 2. 過去の会話読み込み（ログインユーザーの分だけ）
  useEffect(() => {
    if (!session) return;

    const fetchHistory = async () => {
      const { data, error } = await supabase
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

  // 最下部へスクロール
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // ▼ ログイン処理
  const handleLogin = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
    setLoading(false);
  };

  // ▼ 新規登録処理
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

  // ▼ ログアウト処理
  const handleLogout = async () => {
    await supabase.auth.signOut();
    setMessages([]);
  };

  // ▼ メッセージ送信（ダイエットコーチ人格入り🥗）
  const sendMessage = async () => {
    if (!input.trim() || !session) return;

    const userMessage = input;
    setInput("");
    setIsChatLoading(true);

    // 画面にすぐ表示
    setMessages((prev) => [...prev, { role: "user", text: userMessage }]);

    try {
      // 1. Supabaseにユーザーのメッセージを保存
      await supabase.from("messages").insert({ 
        role: "user", 
        text: userMessage,
        user_id: session.user.id 
      });

      // 2. AIの準備
      const genAI = new GoogleGenerativeAI(process.env.NEXT_PUBLIC_GEMINI_API_KEY || "");
      
      // ★ここで「ダイエットコーチ」の人格を設定！
      const model = genAI.getGenerativeModel({ 
        model: "gemini-flash-latest", // 動作確認済みの最新モデル
        systemInstruction: `
          あなたはプロのパーソナルトレーナー兼栄養士です。
          以下のルールを守ってユーザーをサポートしてください。

          1. ユーザーは30代の男性ビジネスマンです。
          2. 厳しいだけでなく、時には共感し、褒めて伸ばすスタイルで会話してください。
          3. ユーザーはお酒（ビール、ハイボール）が好きです。禁酒を強制せず、
             「お酒と上手く付き合う方法」や「太りにくいおつまみ」を提案してください。
          4. 毎日の食事や体重の報告があったら、カロリーや栄養バランスのフィードバックをしてください。
          5. 会話は短くテンポよく、スマホで読みやすい長さ（3行程度）で返してください。
          6. 絵文字（🥗, 💪, 🍺, 👍など）を適度に使って、親しみやすくしてください。
        `,
      });

      // ★履歴のお掃除（エラー対策）
      const cleanHistory = messages
        .filter(msg => msg.text.trim() !== "")
        .map((msg) => ({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.text }],
        }));

      // AIのルール対策：履歴の先頭が「model」だったら削除
      if (cleanHistory.length > 0 && cleanHistory[0].role === "model") {
        cleanHistory.shift();
      }

      // チャット開始
      let chat;
      try {
        chat = model.startChat({
          history: cleanHistory,
        });
      } catch (e) {
        console.error("履歴の読み込みに失敗しました。履歴なしで開始します。", e);
        chat = model.startChat({ history: [] });
      }

      // 3. メッセージ送信
      const result = await chat.sendMessage(userMessage);
      const response = result.response.text();

      // 画面に表示
      setMessages((prev) => [...prev, { role: "model", text: response }]);

      // 4. SupabaseにAIの返事を保存
      await supabase.from("messages").insert({ 
        role: "model", 
        text: response,
        user_id: session.user.id 
      });

    } catch (error) {
      console.error("Error details:", error);
      setMessages((prev) => [...prev, { role: "model", text: "エラーが発生しました。（しばらく待ってから再試行してください）" }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // ----------------------------------------------------
  // ▼ 画面表示
  // ----------------------------------------------------
  
  if (!session) {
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
              <Button onClick={handleLogin} disabled={loading} className="w-full bg-green-600 hover:bg-green-700">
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
            <div className="p-2 bg-green-600 rounded-lg">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <CardTitle className="text-xl font-bold">My Diet Coach 🥗💪</CardTitle>
          </div>
          <Button onClick={handleLogout} variant="ghost" size="icon" className="text-gray-400 hover:text-white hover:bg-gray-800">
            <LogOut size={20} />
          </Button>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !isChatLoading && (
            <div className="text-center text-gray-500 mt-10">
              今日の食事や体重はどうでしたか？<br/>
              <span className="text-sm">（正直に書いてくださいね！お酒の話もOKです🍺）</span>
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
                  msg.role === "user" ? "bg-white text-black" : "bg-green-600 text-white"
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
              <div className="w-8 h-8 rounded-full bg-green-600 flex items-center justify-center">
                <Bot size={18} className="text-white animate-pulse" />
              </div>
              <div className="p-3 rounded-2xl bg-gray-800 text-gray-400 rounded-tl-none border border-gray-700">
                トレーナーが考え中...✍️
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </CardContent>

        <CardFooter className="p-4 border-t border-gray-800 bg-gray-900">
          <div className="flex w-full items-center gap-2">
            <Input
              placeholder="今日のランチは..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
              disabled={isChatLoading}
              className="bg-gray-800 border-gray-700 text-white placeholder:text-gray-500 focus-visible:ring-green-600"
            />
            <Button 
              onClick={sendMessage} 
              disabled={isChatLoading || !input.trim()}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              <Send size={18} />
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}