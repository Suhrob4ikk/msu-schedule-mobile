/** Монета — та же картинка, что на сайте (public/coin.png; мельче 40 px — coin-sm.png без надписей). */
import { Image } from 'react-native';

const BIG = require('../../assets/coin.png');
const SMALL = require('../../assets/coin-sm.png');

export default function Coin({ size = 20 }: { size?: number }) {
  return <Image source={size >= 40 ? BIG : SMALL} style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no" />;
}
