import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/** The SPACZ "S" mark: navy tile, white S, amber focus dot. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Rect width={32} height={32} rx={10} fill="#123B6D" />
        <Path
          d="M10 20.5c0 1.9 2.2 3 6 3s6-1.4 6-3.6c0-4.8-11.6-2.6-11.6-7.6C10.4 10.1 12.6 8.5 16 8.5c3 0 5.2 1.1 5.6 3"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={2.6}
          strokeLinecap="round"
        />
        <Circle cx={23.5} cy={8.5} r={2.2} fill="#F59E0B" />
      </Svg>
    </View>
  );
}
