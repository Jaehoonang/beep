import { Stack } from "expo-router";
import { View } from "react-native";
import { useFonts } from "expo-font";
import { SessionProvider } from "../lib/session";
import { FONT, FONT_ASSETS } from "../lib/fonts";

export default function RootLayout() {
  // 글꼴 파일을 다 읽은 뒤에 화면을 그린다 (읽기 전에는 글자가 흔들리지 않도록)
  const [loaded] = useFonts(FONT_ASSETS);
  if (!loaded) return null;

  return (
    <SessionProvider>
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerTitleStyle: { fontFamily: FONT.bold } }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
        </Stack>
      </View>
    </SessionProvider>
  );
}
