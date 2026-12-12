export type DeviceType = 'MOBILE' | 'TABLET' | 'WATCH' | 'OTHER';
export type DeviceBrand = { value: string; label: string; models: string[] };

const applePhones = ['iPhone Duo','iPhone 18 Pro Max','iPhone 18 Pro','iPhone Air','iPhone 17 Pro Max','iPhone 17 Pro','iPhone 17','iPhone 17e','iPhone 16 Pro Max','iPhone 16 Pro','iPhone 16 Plus','iPhone 16','iPhone 15 Pro Max','iPhone 15 Pro','iPhone 15 Plus','iPhone 15','iPhone 14 Pro Max','iPhone 14 Pro','iPhone 14 Plus','iPhone 14','iPhone 13 Pro Max','iPhone 13 Pro','iPhone 13','iPhone 13 mini','iPhone 12 Pro Max','iPhone 12 Pro','iPhone 12','iPhone 12 mini','iPhone 11 Pro Max','iPhone 11 Pro','iPhone 11','iPhone SE'];
const samsungPhones = ['Galaxy S26 Ultra','Galaxy S26+','Galaxy S26','Galaxy S25 Ultra','Galaxy S25+','Galaxy S25','Galaxy S24 Ultra','Galaxy S24+','Galaxy S24','Galaxy S23 Ultra','Galaxy S23+','Galaxy S23','Galaxy S22 Ultra','Galaxy S22+','Galaxy S22','Galaxy S21 FE','Galaxy A56','Galaxy A55','Galaxy A54','Galaxy A53','Galaxy A36','Galaxy A35','Galaxy A34','Galaxy A25','Galaxy A24','Galaxy A15','Galaxy A14','Galaxy Z Fold6','Galaxy Z Flip6'];
const xiaomiPhones = ['Xiaomi 18 Pro Max','Xiaomi 18 Pro','Xiaomi 17T Pro','Xiaomi 17T','Xiaomi 17 Ultra','Xiaomi 15 Ultra','Xiaomi 15','Xiaomi 14 Ultra','Xiaomi 14','Xiaomi 13T Pro','Xiaomi 13T','Xiaomi 13','Xiaomi 12T Pro','Xiaomi 12T','Xiaomi 12'];
const redmiPhones = ['Redmi Note 17 Pro Max 5G','Redmi Note 17 Pro 5G','Redmi 17 5G','Redmi 17','Redmi 17C 5G','Redmi Note 15 Pro+ 5G','Redmi Note 15 Pro','Redmi Note 15 5G','Redmi Note 14 Pro+','Redmi Note 14 Pro','Redmi Note 14','Redmi Note 13 Pro+','Redmi Note 13 Pro','Redmi Note 13','Redmi Note 12 Pro','Redmi Note 12','Redmi 13','Redmi 12','Redmi 10'];
const pocoPhones = ['POCO F9 Ultra','POCO F9 Pro','POCO F8 Ultra','POCO F7 Ultra','POCO F7 Pro','POCO F6 Pro','POCO F6','POCO X7 Pro','POCO X6 Pro','POCO X6','POCO M6 Pro','POCO M5'];

export const DEVICE_CATALOG: Record<DeviceType, DeviceBrand[]> = {
  MOBILE: [
    { value: 'Apple', label: 'Apple', models: applePhones },
    { value: 'Samsung', label: 'Samsung', models: samsungPhones },
    { value: 'Xiaomi', label: 'Xiaomi', models: xiaomiPhones },
    { value: 'Redmi', label: 'Redmi', models: redmiPhones },
    { value: 'POCO', label: 'POCO', models: pocoPhones },
    { value: 'Huawei', label: 'Huawei', models: ['Pura 70 Pro','Pura 70','P60 Pro','P50 Pro','Nova 12','Nova 11','Mate 50 Pro','Mate 40 Pro','Y9a','Y7a'] },
    { value: 'Honor', label: 'Honor', models: ['Magic7 Pro','Magic6 Pro','Magic V3','200 Pro','200','90','X9b','X8b','X7b'] },
    { value: 'Google', label: 'Google Pixel', models: ['Pixel 9 Pro XL','Pixel 9 Pro','Pixel 9','Pixel 8 Pro','Pixel 8','Pixel 7 Pro','Pixel 7','Pixel 6a'] },
    { value: 'Motorola', label: 'Motorola', models: ['Edge 50 Ultra','Edge 50 Pro','Edge 40 Pro','Moto G85','Moto G54','Moto G34'] },
    { value: 'OnePlus', label: 'OnePlus', models: ['OnePlus 13','OnePlus 12','OnePlus 12R','OnePlus 11','Nord 4','Nord CE4'] },
    { value: 'Oppo', label: 'OPPO', models: ['Find X8 Pro','Find X8','Reno 12 Pro','Reno 12','A98','A78'] },
    { value: 'Realme', label: 'realme', models: ['GT 7 Pro','GT 6','12 Pro+','12 Pro','11 Pro+','C67'] },
    { value: 'Nokia', label: 'Nokia', models: ['G42','G22','C32','C22','XR21'] },
    { value: 'Asus', label: 'ASUS', models: ['ROG Phone 8 Pro','ROG Phone 8','Zenfone 11 Ultra','Zenfone 10'] },
    { value: 'Other', label: 'سایر برندها', models: [] },
  ],
  TABLET: [
    { value: 'Apple', label: 'Apple iPad', models: ['iPad Pro 13-inch (M4)','iPad Pro 11-inch (M4)','iPad Air 13-inch (M2)','iPad Air 11-inch (M2)','iPad (10th generation)','iPad mini (6th generation)','iPad Pro 12.9-inch','iPad Air (5th generation)'] },
    { value: 'Samsung', label: 'Samsung', models: ['Galaxy Tab S10 Ultra','Galaxy Tab S10+','Galaxy Tab S9 Ultra','Galaxy Tab S9+','Galaxy Tab S9','Galaxy Tab S9 FE','Galaxy Tab S8','Galaxy Tab A9+','Galaxy Tab A9'] },
    { value: 'Xiaomi', label: 'Xiaomi', models: ['Xiaomi Pad 7 Pro','Xiaomi Pad 7','Xiaomi Pad 6S Pro','Xiaomi Pad 6','Redmi Pad Pro','Redmi Pad SE'] },
    { value: 'Huawei', label: 'Huawei', models: ['MatePad Pro 13.2','MatePad Pro 11','MatePad 11.5','MatePad SE 11'] },
    { value: 'Lenovo', label: 'Lenovo', models: ['Tab P12','Tab P11 Pro','Tab M11','Tab M10'] },
    { value: 'Honor', label: 'Honor', models: ['MagicPad 2','MagicPad 13','Pad 9','Pad X9'] },
    { value: 'Microsoft', label: 'Microsoft Surface', models: ['Surface Pro 11','Surface Pro 10','Surface Go 4','Surface Pro 9'] },
    { value: 'Other', label: 'سایر برندها', models: [] },
  ],
  WATCH: [
    { value: 'Apple', label: 'Apple Watch', models: ['Apple Watch Ultra 2','Apple Watch Series 10','Apple Watch Series 9','Apple Watch Series 8','Apple Watch SE (2nd generation)'] },
    { value: 'Samsung', label: 'Samsung', models: ['Galaxy Watch Ultra','Galaxy Watch7','Galaxy Watch6 Classic','Galaxy Watch6','Galaxy Watch5 Pro','Galaxy Watch5'] },
    { value: 'Huawei', label: 'Huawei', models: ['Watch GT 5 Pro','Watch GT 5','Watch GT 4','Watch Fit 3','Watch 4 Pro'] },
    { value: 'Garmin', label: 'Garmin', models: ['Fenix 8','Forerunner 965','Venu 3','Instinct 2'] },
    { value: 'Xiaomi', label: 'Xiaomi', models: ['Watch 2 Pro','Watch 2','Redmi Watch 4','Mi Watch'] },
    { value: 'Amazfit', label: 'Amazfit', models: ['Balance','GTR 4','GTS 4','T-Rex 3','Bip 5'] },
    { value: 'Other', label: 'سایر برندها', models: [] },
  ],
  OTHER: [{ value: 'Other', label: 'سایر دستگاه‌ها', models: [] }],
};

export function brandsFor(type: DeviceType): DeviceBrand[] { return DEVICE_CATALOG[type] ?? DEVICE_CATALOG.OTHER; }
export function modelsFor(type: DeviceType, brand: string): string[] { return brandsFor(type).find((item) => item.value === brand)?.models ?? []; }
