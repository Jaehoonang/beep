import { Stack } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Intro } from "../components/Intro";
import { useFonts } from "expo-font";
import { SessionProvider } from "../lib/session";
import { FONT, FONT_ASSETS } from "../lib/fonts";

export default function RootLayout() {
  // 글꼴 파일을 다 읽은 뒤에 화면을 그린다 (읽기 전에는 글자가 흔들리지 않도록)
  const [loaded] = useFonts(FONT_ASSETS);
  // 앱을 열 때 한 번 "beep" 인트로를 보여 준다
  const [introDone, setIntroDone] = useState(false);
  const onIntroDone = useCallback(() => setIntroDone(true), []);
  if (!loaded) return null;

  return (
    <SessionProvider>
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerTitleStyle: { fontFamily: FONT.bold } }}>
          <Stack.Screen name="index" options={{ title: "beep" }} />
        </Stack>
        {!introDone && <Intro onDone={onIntroDone} />}
      </View>
    </SessionProvider>
  );
}
