export const INDIAN_STATES_DISTRICTS: Record<string, string[]> = {
  'Tamil Nadu': [
    'Chennai', 'Coimbatore', 'Erode', 'Madurai', 'Salem', 'Thanjavur',
    'Tiruchirappalli', 'Tirunelveli', 'Tiruppur', 'Vellore', 'Dindigul',
    'Kanchipuram', 'Krishnagiri', 'Namakkal', 'Theni', 'Thoothukudi', 'Villupuram',
  ],
  'Karnataka': [
    'Bengaluru Urban', 'Bengaluru Rural', 'Mysuru', 'Mandya', 'Hassan',
    'Belagavi', 'Dharwad', 'Hubballi', 'Shivamogga', 'Tumakuru', 'Davanagere', 'Raichur',
  ],
  'Andhra Pradesh': [
    'Guntur', 'Krishna', 'East Godavari', 'West Godavari', 'Chittoor',
    'Kurnool', 'Anantapur', 'Nellore', 'Prakasam', 'Visakhapatnam',
  ],
  'Telangana': [
    'Hyderabad', 'Warangal', 'Nizamabad', 'Khammam', 'Karimnagar',
    'Nalgonda', 'Mahbubnagar', 'Adilabad', 'Medak', 'Rangareddy',
  ],
  'Kerala': [
    'Thiruvananthapuram', 'Ernakulam', 'Thrissur', 'Palakkad', 'Kozhikode',
    'Wayanad', 'Idukki', 'Kottayam', 'Alappuzha', 'Kollam',
  ],
  'Maharashtra': [
    'Pune', 'Nashik', 'Nagpur', 'Aurangabad', 'Kolhapur', 'Solapur',
    'Satara', 'Sangli', 'Ahmednagar', 'Jalgaon', 'Amravati', 'Latur',
  ],
  'Punjab': [
    'Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda',
    'Sangrur', 'Moga', 'Firozpur', 'Hoshiarpur', 'Karnal',
  ],
  'Haryana': [
    'Karnal', 'Hisar', 'Rohtak', 'Ambala', 'Kurukshetra',
    'Sirsa', 'Panipat', 'Sonipat', 'Bhiwani', 'Jind',
  ],
  'Uttar Pradesh': [
    'Lucknow', 'Varanasi', 'Kanpur', 'Agra', 'Meerut', 'Prayagraj',
    'Gorakhpur', 'Bareilly', 'Aligarh', 'Mathura', 'Jhansi', 'Saharanpur',
  ],
  'Madhya Pradesh': [
    'Indore', 'Bhopal', 'Ujjain', 'Jabalpur', 'Gwalior',
    'Sagar', 'Ratlam', 'Dewas', 'Sehore', 'Hoshangabad',
  ],
  'Gujarat': [
    'Ahmedabad', 'Rajkot', 'Surat', 'Vadodara', 'Junagadh',
    'Bhavnagar', 'Anand', 'Mehsana', 'Jamnagar', 'Banaskantha',
  ],
  'Rajasthan': [
    'Jaipur', 'Jodhpur', 'Kota', 'Udaipur', 'Bikaner',
    'Ajmer', 'Alwar', 'Sri Ganganagar', 'Sikar', 'Bharatpur',
  ],
  'West Bengal': [
    'Kolkata', 'Hooghly', 'Burdwan', 'Nadia', 'Murshidabad',
    'Bankura', 'Paschim Medinipur', 'Jalpaiguri', 'Malda', 'Howrah',
  ],
  'Bihar': [
    'Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur', 'Darbhanga',
    'Purnia', 'Nalanda', 'Rohtas', 'Vaishali', 'Samastipur',
  ],
  'Odisha': [
    'Bhubaneswar', 'Cuttack', 'Puri', 'Sambalpur', 'Balasore',
    'Ganjam', 'Mayurbhanj', 'Koraput', 'Kalahandi', 'Bolangir',
  ],
};

export const INDIAN_STATES = Object.keys(INDIAN_STATES_DISTRICTS);

export const SUPPORTED_LANGUAGES = [
  { code: 'English', label: 'English', bcp47: 'en-IN' },
  { code: 'Tamil', label: 'தமிழ் (Tamil)', bcp47: 'ta-IN' },
  { code: 'Hindi', label: 'हिन्दी (Hindi)', bcp47: 'hi-IN' },
  { code: 'Telugu', label: 'తెలుగు (Telugu)', bcp47: 'te-IN' },
  { code: 'Kannada', label: 'ಕನ್ನಡ (Kannada)', bcp47: 'kn-IN' },
  { code: 'Malayalam', label: 'മലയാളം (Malayalam)', bcp47: 'ml-IN' },
  { code: 'Marathi', label: 'मराठी (Marathi)', bcp47: 'mr-IN' },
  { code: 'Punjabi', label: 'ਪੰਜਾਬੀ (Punjabi)', bcp47: 'pa-IN' },
];

export const PRIMARY_CROPS = [
  'Rice', 'Wheat', 'Maize', 'Cotton', 'Sugarcane', 'Tomato',
  'Onion', 'Potato', 'Chilli', 'Turmeric', 'Groundnut', 'Soybean',
  'Banana', 'Coconut', 'Coffee', 'Tea', 'Ragi', 'Pulses', 'Mustard', 'Mango',
];

export const EQUIPMENT_CATEGORIES = [
  'Tractor',
  'Harvester',
  'Rotavator',
  'Seed Drill',
  'Power Tiller',
  'Sprayer',
  'Water Pump',
  'Thresher',
  'Transport Truck',
  'Mini Trailer',
  'Drone Sprayer',
  'Other',
];

export const DISEASE_CROP_OPTIONS = [
  'Rice', 'Tomato', 'Potato', 'Cotton', 'Wheat', 'Maize',
  'Banana', 'Chilli', 'Sugarcane', 'Groundnut', 'Mango', 'Grape', 'Onion', 'General',
];
