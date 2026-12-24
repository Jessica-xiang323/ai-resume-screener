import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Stack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { AuthContext } from "../context/AuthContext";
import {
  getAuthState,
  loginAccount,
  logoutAccount,
  registerAccount,
  setupAccount,
} from "../lib/api";
import type { AuthUser } from "../lib/api";
import { getErrorMessage } from "../lib/format";
import { toast } from "../ui";

type Phase = "loading" | "error" | "setup" | "login" | "register" | "ready";

interface AuthGateProps {
  children: ReactNode;
}

function friendlyAuthError(cause: unknown): string {
  const message = getErrorMessage(cause);
  if (message.includes("LOGIN_BAD_CREDENTIALS")) return "邮箱或密码错误";
  if (message.includes("LOGIN_USER_NOT_VERIFIED")) return "账号尚未完成验证";
  return message;
}

export function AuthGate({ children }: AuthGateProps) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loadError, setLoadError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const loadState = useCallback(async () => {
    setPhase("loading");
    setLoadError("");
    try {
      const state = await getAuthState();
      if (state.authenticated && state.user) {
        setUser(state.user);
        setPhase("ready");
      } else {
        setUser(null);
        setPhase(state.setup_required ? "setup" : "login");
      }
    } catch (cause) {
      setLoadError(getErrorMessage(cause));
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setPhase("login");
    };
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const state = await getAuthState();
      if (state.authenticated && state.user) {
        setUser(state.user);
      } else {
        setUser(null);
        setPhase(state.setup_required ? "setup" : "login");
      }
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const account = email.trim().toLowerCase();
    const needsPasswordConfirm = phase === "setup" || phase === "register";
    setFormError("");
    if (!account) {
      setFormError("请输入邮箱");
      return;
    }
    if (phase === "register" && !inviteCode.trim()) {
      setFormError("请输入邀请码");
      return;
    }
    if (needsPasswordConfirm && password.length < 8) {
      setFormError("密码至少 8 位");
      return;
    }
    if (!password) {
      setFormError("请输入密码");
      return;
    }
    if (needsPasswordConfirm && password !== confirm) {
      setFormError("两次输入的密码不一致");
      return;
    }
    setBusy(true);
    try {
      if (phase === "setup") {
        await setupAccount(account, password);
      } else if (phase === "register") {
        await registerAccount(account, password, inviteCode);
      }
      await loginAccount(account, password);
      const state = await getAuthState();
      if (state.authenticated && state.user) {
        setUser(state.user);
        setPhase("ready");
        toast.success(
          phase === "setup" ? "管理员账号已创建" : phase === "register" ? "注册成功" : "登录成功",
        );
        setPassword("");
        setConfirm("");
        setInviteCode("");
      } else {
        setFormError("登录未生效，请检查 Cookie 设置");
      }
    } catch (cause) {
      setFormError(friendlyAuthError(cause));
    } finally {
      setBusy(false);
    }
  }

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } catch {
      // Local state is cleared even if the server is unreachable.
    }
    setUser(null);
    setPhase("login");
    setPassword("");
    setConfirm("");
    setInviteCode("");
  }, []);

  const contextValue = useMemo(
    () => (user ? { user, refresh, logout } : null),
    [user, refresh, logout],
  );

  if (phase === "loading") {
    return (
      <Center role="main" axis="both" padding={6} style={{ minHeight: "100vh" }}>
        <Text type="body" color="secondary" size="sm">
          正在检查登录状态…
        </Text>
      </Center>
    );
  }

  if (phase === "error") {
    return (
      <Center role="main" axis="both" padding={6} style={{ minHeight: "100vh" }}>
        <Card padding={8} width="100%" maxWidth={400} elevation="low">
          <Stack gap={4}>
            <Heading level={2} accessibilityLevel={1}>
              无法连接服务
            </Heading>
            <Banner status="error" title={loadError || "请确认后端已启动"} />
            <Button variant="primary" label="重试" onClick={() => void loadState()} />
          </Stack>
        </Card>
      </Center>
    );
  }

  if (phase === "setup" || phase === "login" || phase === "register") {
    const isSetup = phase === "setup";
    const isRegister = phase === "register";
    return (
      <Center
        role="main"
        axis="both"
        padding={6}
        style={{ minHeight: "100vh", backgroundColor: "var(--color-background-body)" }}
      >
        <Stack gap={4} width="100%" maxWidth={400} hAlign="center">
          <Stack gap={2} hAlign="center">
            <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" width={40} height={40} />
            <Heading level={2} accessibilityLevel={1}>
              AI 初筛工作台
            </Heading>
          </Stack>

          <Card padding={8} width="100%" elevation="low">
            <form onSubmit={handleSubmit} noValidate>
              <Stack gap={4}>
                <Stack gap={1} hAlign="center">
                  <Heading level={3}>
                    {isSetup ? "创建管理员账号" : isRegister ? "使用邀请码注册" : "登录"}
                  </Heading>
                  <Text type="supporting" color="secondary">
                    {isSetup
                      ? "首次使用，请设置登录邮箱与密码（Argon2 加密保存）。"
                      : isRegister
                        ? "注册需要管理员提供的邀请码，注册后可立即登录。"
                        : "使用邮箱与密码登录。"}
                  </Text>
                </Stack>

                {formError && <Banner status="error" title={formError} />}

                <Stack gap={3}>
                  <TextInput
                    label="邮箱"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={setEmail}
                    autoComplete="email"
                    hasAutoFocus
                    size="lg"
                  />
                  {isRegister && (
                    <TextInput
                      label="邀请码"
                      placeholder="HR-XXXX-XXXX-XXXX"
                      value={inviteCode}
                      onChange={setInviteCode}
                      autoComplete="off"
                      hasAutoCorrect={false}
                      hasSpellCheck={false}
                      size="lg"
                    />
                  )}
                  <TextInput
                    label="密码"
                    type="password"
                    placeholder={isSetup || isRegister ? "至少 8 位" : "输入密码"}
                    value={password}
                    onChange={(value) => {
                      setPassword(value);
                      setFormError("");
                    }}
                    autoComplete={isSetup || isRegister ? "new-password" : "current-password"}
                    size="lg"
                  />
                  {(isSetup || isRegister) && (
                    <TextInput
                      label="确认密码"
                      type="password"
                      placeholder="再次输入密码"
                      value={confirm}
                      onChange={setConfirm}
                      autoComplete="new-password"
                      size="lg"
                    />
                  )}
                </Stack>

                <Button
                  variant="primary"
                  type="submit"
                  label={isSetup ? "创建并进入" : isRegister ? "注册并登录" : "登录"}
                  size="lg"
                  width="100%"
                  isLoading={busy}
                />

                {phase === "login" && (
                  <Button
                    variant="ghost"
                    type="button"
                    label="使用邀请码注册"
                    size="md"
                    width="100%"
                    onClick={() => {
                      setPhase("register");
                      setFormError("");
                    }}
                  />
                )}
                {phase === "register" && (
                  <Button
                    variant="ghost"
                    type="button"
                    label="已有账号？返回登录"
                    size="md"
                    width="100%"
                    onClick={() => {
                      setPhase("login");
                      setFormError("");
                    }}
                  />
                )}
              </Stack>
            </form>
          </Card>

          <Text type="supporting" color="secondary">
            账号数据仅保存在本机后端，密码不可逆加密存储。
          </Text>
        </Stack>
      </Center>
    );
  }

  if (!contextValue) return null;
  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}
