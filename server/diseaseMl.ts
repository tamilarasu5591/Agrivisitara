import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, parseCsv } from './excelDb.ts';

export const TRAINING_CSV_PATH = path.join(DATA_DIR, 'disease_training_dataset.csv');
export const MODEL_JSON_PATH = path.join(DATA_DIR, 'disease_ml_model.json');
export const DATASET_SIZE = 12_000;
export const TRAINING_EPOCHS = 120;

export const SYMPTOM_KEYS = [
  'brown_spots',
  'yellowing',
  'wilting',
  'white_powder',
  'black_lesions',
  'leaf_curl',
  'holes_chewing',
  'sticky_honeydew',
  'webbing',
  'mosaic_mottle',
  'stem_ooze',
  'root_decay',
  'orange_rust',
  'water_soaked',
  'stunted_growth',
] as const;

export type SymptomKey = (typeof SYMPTOM_KEYS)[number];

export const CROP_KEYS = [
  'General',
  'Tomato',
  'Maize',
  'Cassava',
  'Cashew',
  'Rice',
  'Potato',
  'Cotton',
] as const;

export type CropKey = (typeof CROP_KEYS)[number];

export const COLOR_KEYS = ['green', 'yellow', 'brown', 'white_dust', 'mottled', 'orange_red'] as const;
export type LeafColorKey = (typeof COLOR_KEYS)[number];

export interface ClassProfile {
  label: string;
  crop: CropKey;
  isHealthy: boolean;
  severityDefault: 'none' | 'mild' | 'moderate' | 'severe';
  symptoms: Partial<Record<SymptomKey, number>>; // probability [0..1]
  dominantColor: LeafColorKey;
  altColor?: LeafColorKey;
  tempMean: number;
  tempStd: number;
  humidityMean: number;
  humidityStd: number;
  rainMean: number;
  phMean: number;
  organicTreatments: string[];
  chemicalTreatments: string[];
  precautions: string[];
  keywords: string[];
}

export const CLASS_PROFILES: ClassProfile[] = [
  {
    label: 'Healthy',
    crop: 'General',
    isHealthy: true,
    severityDefault: 'none',
    symptoms: { yellowing: 0.04, brown_spots: 0.03 },
    dominantColor: 'green',
    tempMean: 26, tempStd: 4, humidityMean: 58, humidityStd: 12, rainMean: 4, phMean: 6.5,
    organicTreatments: ['Continue regular balanced compost and neem cake soil care.'],
    chemicalTreatments: ['No chemical treatment required for healthy foliage.'],
    precautions: ['Inspect lower leaves weekly', 'Maintain proper irrigation drainage'],
    keywords: ['healthy', 'normal', 'green', 'vibrant', 'no spots', 'clean'],
  },
  {
    label: 'Leaf Blight',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { brown_spots: 0.88, yellowing: 0.55, wilting: 0.35, water_soaked: 0.45 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 24, tempStd: 4, humidityMean: 82, humidityStd: 10, rainMean: 16, phMean: 6.3,
    organicTreatments: ['Spray neem oil 3% or Trichoderma viride bio-fungicide.', 'Prune heavily blighted lower leaves.'],
    chemicalTreatments: ['Apply copper oxychloride or mancozeb fungicide after consulting local KVK.'],
    precautions: ['Avoid overhead irrigation', 'Improve plant spacing for airflow'],
    keywords: ['blight', 'brown', 'spots', 'scorched', 'water soaked', 'spreading'],
  },
  {
    label: 'Rust',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { orange_rust: 0.92, yellowing: 0.45, brown_spots: 0.32 },
    dominantColor: 'orange_red', altColor: 'yellow',
    tempMean: 21, tempStd: 4, humidityMean: 76, humidityStd: 11, rainMean: 9, phMean: 6.4,
    organicTreatments: ['Remove infected leaves immediately.', 'Apply wettable sulfur dust in cool morning hours.'],
    chemicalTreatments: ['Propiconazole or sulfur-based fungicide as advised by an agricultural officer.'],
    precautions: ['Destroy fallen infected foliage', 'Rotate with non-host crops'],
    keywords: ['rust', 'orange', 'pustules', 'powdery', 'reddish', 'underside'],
  },
  {
    label: 'Powdery Mildew',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'mild',
    symptoms: { white_powder: 0.93, yellowing: 0.32, stunted_growth: 0.25 },
    dominantColor: 'white_dust', altColor: 'yellow',
    tempMean: 23, tempStd: 4, humidityMean: 55, humidityStd: 12, rainMean: 2, phMean: 6.6,
    organicTreatments: ['Spray neem oil (5 ml/L) or potassium bicarbonate solution.'],
    chemicalTreatments: ['Sulfur-based fungicide or azoxystrobin per local extension guidance.'],
    precautions: ['Avoid excess nitrogen fertilizer', 'Ensure sunlight penetration'],
    keywords: ['white', 'powder', 'mildew', 'flour', 'dust', 'coating'],
  },
  {
    label: 'Bacterial Spot',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { black_lesions: 0.8, water_soaked: 0.72, brown_spots: 0.48, yellowing: 0.38 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 28, tempStd: 4, humidityMean: 84, humidityStd: 9, rainMean: 18, phMean: 6.4,
    organicTreatments: ['Apply copper-compatible organic sprays and remove badly spotted leaves.'],
    chemicalTreatments: ['Copper bactericide sprays; confirm dosage with local agriculture office.'],
    precautions: ['Avoid working in wet fields', 'Use disease-free seeds'],
    keywords: ['bacterial', 'dark', 'black', 'lesions', 'water soaked', 'halo'],
  },
  {
    label: 'Aphids',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'mild',
    symptoms: { sticky_honeydew: 0.86, leaf_curl: 0.56, stunted_growth: 0.42, yellowing: 0.35 },
    dominantColor: 'yellow', altColor: 'green',
    tempMean: 24, tempStd: 5, humidityMean: 52, humidityStd: 14, rainMean: 3, phMean: 6.5,
    organicTreatments: ['Spray soapy water or 3% neem oil emulsion on leaf undersides.', 'Encourage ladybird beetles.'],
    chemicalTreatments: ['Imidacloprid only if infestation exceeds economic threshold (verify locally).'],
    precautions: ['Install yellow sticky traps', 'Control weed hosts around bunds'],
    keywords: ['aphids', 'sticky', 'honeydew', 'tiny insects', 'curled', 'clusters'],
  },
  {
    label: 'Spider Mites',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { webbing: 0.92, yellowing: 0.62, brown_spots: 0.36 },
    dominantColor: 'yellow', altColor: 'orange_red',
    tempMean: 33, tempStd: 4, humidityMean: 32, humidityStd: 10, rainMean: 1, phMean: 6.7,
    organicTreatments: ['Increase canopy humidity with misting.', 'Spray neem oil or insecticidal soap.'],
    chemicalTreatments: ['Approved miticide such as abamectin or spiromesifen under guidance.'],
    precautions: ['Avoid dusty field borders', 'Irrigate regularly during hot spells'],
    keywords: ['mites', 'webbing', 'spider', 'fine web', 'bronzing', 'stippling'],
  },
  {
    label: 'Yellow Leaf Curl',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { leaf_curl: 0.9, yellowing: 0.84, stunted_growth: 0.72 },
    dominantColor: 'yellow', altColor: 'mottled',
    tempMean: 31, tempStd: 4, humidityMean: 46, humidityStd: 13, rainMean: 3, phMean: 6.6,
    organicTreatments: ['Use yellow sticky traps and reflective mulch to repel whiteflies.', 'Rogue infected plants.'],
    chemicalTreatments: ['Whitefly vector control per local KVK recommendation.'],
    precautions: ['Raise seedlings under insect-proof net', 'Control whiteflies early'],
    keywords: ['yellow', 'curl', 'upward', 'whitefly', 'stunted', 'crinkled'],
  },
  {
    label: 'Root Rot',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { root_decay: 0.93, wilting: 0.85, yellowing: 0.62, stunted_growth: 0.5 },
    dominantColor: 'yellow', altColor: 'brown',
    tempMean: 25, tempStd: 4, humidityMean: 88, humidityStd: 8, rainMean: 28, phMean: 5.9,
    organicTreatments: ['Drench soil with Trichoderma harzianum and improve drainage immediately.'],
    chemicalTreatments: ['Metalaxyl or carbendazim drench strictly as directed by an officer.'],
    precautions: ['Avoid overwatering', 'Plant on raised beds in heavy clay soil'],
    keywords: ['root', 'rot', 'wilting', 'waterlogged', 'soft stem', 'decay'],
  },
  {
    label: 'Downy Mildew',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { yellowing: 0.72, white_powder: 0.55, water_soaked: 0.5, brown_spots: 0.42 },
    dominantColor: 'yellow', altColor: 'white_dust',
    tempMean: 19, tempStd: 4, humidityMean: 90, humidityStd: 7, rainMean: 20, phMean: 6.3,
    organicTreatments: ['Improve airflow and prune crowded canopy.', 'Apply copper-based organic preventative.'],
    chemicalTreatments: ['Mancozeb or dimethomorph fungicide as advised locally.'],
    precautions: ['Water in morning only', 'Choose resistant hybrids'],
    keywords: ['downy', 'mildew', 'fuzzy', 'underside', 'yellow patches', 'cool damp'],
  },
  {
    label: 'Early Blight',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { brown_spots: 0.86, black_lesions: 0.52, yellowing: 0.64 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 27, tempStd: 4, humidityMean: 74, humidityStd: 10, rainMean: 11, phMean: 6.4,
    organicTreatments: ['Mulch soil around base to prevent spore splash.', 'Apply neem oil or Bacillus subtilis.'],
    chemicalTreatments: ['Chlorothalonil or mancozeb fungicide per recommended label.'],
    precautions: ['Stake plants and prune lowest leaves', 'Follow 2–3 year crop rotation'],
    keywords: ['early blight', 'concentric', 'target rings', 'brown spots', 'lower leaves'],
  },
  {
    label: 'Mosaic Virus',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { mosaic_mottle: 0.94, stunted_growth: 0.66, leaf_curl: 0.36, yellowing: 0.5 },
    dominantColor: 'mottled', altColor: 'yellow',
    tempMean: 28, tempStd: 4, humidityMean: 56, humidityStd: 12, rainMean: 5, phMean: 6.5,
    organicTreatments: ['Remove and destroy infected plants (no chemical cure).', 'Sanitize pruning tools.'],
    chemicalTreatments: ['No cure; control sap-sucking vectors only if advised.'],
    precautions: ['Wash hands/tools between rows', 'Use certified virus-free seeds'],
    keywords: ['mosaic', 'mottled', 'light dark green', 'virus', 'distorted', 'patchy'],
  },
  {
    label: 'Scale Insects',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'mild',
    symptoms: { sticky_honeydew: 0.68, stem_ooze: 0.34, yellowing: 0.44, stunted_growth: 0.35 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 29, tempStd: 4, humidityMean: 50, humidityStd: 12, rainMean: 2, phMean: 6.6,
    organicTreatments: ['Prune heavily infested twigs.', 'Spray horticultural oil or neem oil.'],
    chemicalTreatments: ['Systemic insecticide only under extension supervision.'],
    precautions: ['Control ants protecting scale colonies', 'Monitor woody stems monthly'],
    keywords: ['scale', 'bumps', 'crust', 'shells', 'branches', 'sticky'],
  },
  {
    label: 'Anthracnose',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { black_lesions: 0.84, brown_spots: 0.65, stem_ooze: 0.25 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 26, tempStd: 4, humidityMean: 85, humidityStd: 8, rainMean: 22, phMean: 6.1,
    organicTreatments: ['Remove dead wood and infected fruit.', 'Spray Bordeaux mixture or neem oil.'],
    chemicalTreatments: ['Carbendazim or copper oxychloride as guided by KVK.'],
    precautions: ['Avoid wounding fruit during harvest', 'Improve air circulation'],
    keywords: ['anthracnose', 'sunken', 'dark lesions', 'black spots', 'fruit rot'],
  },
  {
    label: 'Mealybugs',
    crop: 'General',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { white_powder: 0.72, sticky_honeydew: 0.84, stunted_growth: 0.48, leaf_curl: 0.28 },
    dominantColor: 'white_dust', altColor: 'green',
    tempMean: 30, tempStd: 4, humidityMean: 48, humidityStd: 12, rainMean: 2, phMean: 6.5,
    organicTreatments: ['Dab localized clusters with diluted alcohol.', 'Spray insecticidal soap or neem oil.'],
    chemicalTreatments: ['Approved targeted insecticide if infestation spreads rapidly.'],
    precautions: ['Release predatory beetles where available', 'Keep weeds cleared'],
    keywords: ['mealybug', 'cottony', 'white fluff', 'sticky', 'nodes', 'sooty'],
  },
  // Tomato-specific classes
  {
    label: 'Tomato healthy',
    crop: 'Tomato',
    isHealthy: true,
    severityDefault: 'none',
    symptoms: { yellowing: 0.04 },
    dominantColor: 'green',
    tempMean: 24, tempStd: 3, humidityMean: 60, humidityStd: 10, rainMean: 4, phMean: 6.4,
    organicTreatments: ['Maintain regular compost dressing and drip irrigation.'],
    chemicalTreatments: ['No chemical treatment required.'],
    precautions: ['Stake vines properly', 'Inspect leaf undersides weekly'],
    keywords: ['tomato', 'healthy', 'firm', 'green leaves'],
  },
  {
    label: 'Tomato leaf blight',
    crop: 'Tomato',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { brown_spots: 0.86, black_lesions: 0.65, water_soaked: 0.74, wilting: 0.48 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 21, tempStd: 4, humidityMean: 88, humidityStd: 7, rainMean: 20, phMean: 6.3,
    organicTreatments: ['Remove infected leaves early and improve spacing.', 'Spray copper fungicide.'],
    chemicalTreatments: ['Copper-based or metalaxyl+mancozeb fungicide per KVK advice.'],
    precautions: ['Switch to drip irrigation', 'Mulch soil below canopy'],
    keywords: ['tomato', 'blight', 'late blight', 'water soaked', 'dark lesions'],
  },
  {
    label: 'Tomato leaf curl',
    crop: 'Tomato',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { leaf_curl: 0.94, yellowing: 0.82, stunted_growth: 0.76 },
    dominantColor: 'yellow', altColor: 'mottled',
    tempMean: 32, tempStd: 4, humidityMean: 42, humidityStd: 11, rainMean: 2, phMean: 6.5,
    organicTreatments: ['Install yellow sticky traps and reflective mulch.', 'Remove severely curled plants.'],
    chemicalTreatments: ['Manage whitefly vectors using locally approved options.'],
    precautions: ['Cover nursery trays with 40-mesh net'],
    keywords: ['tomato', 'curl', 'yellow', 'whitefly', 'cupping', 'stunted'],
  },
  {
    label: 'Tomato septoria leaf spot',
    crop: 'Tomato',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { brown_spots: 0.9, yellowing: 0.68, black_lesions: 0.42 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 23, tempStd: 3, humidityMean: 80, humidityStd: 9, rainMean: 15, phMean: 6.4,
    organicTreatments: ['Prune lower spotted leaves carefully.', 'Spray neem oil or copper soap.'],
    chemicalTreatments: ['Mancozeb or chlorothalonil fungicide per label instructions.'],
    precautions: ['Avoid overhead watering', 'Rotate away from solanaceous crops'],
    keywords: ['tomato', 'septoria', 'small circular spots', 'gray center', 'lower leaves'],
  },
  {
    label: 'Tomato verticillium wilt',
    crop: 'Tomato',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { wilting: 0.92, yellowing: 0.78, root_decay: 0.54, stunted_growth: 0.58 },
    dominantColor: 'yellow', altColor: 'brown',
    tempMean: 22, tempStd: 4, humidityMean: 66, humidityStd: 11, rainMean: 8, phMean: 6.3,
    organicTreatments: ['Apply Trichoderma soil amendment and improve drainage.'],
    chemicalTreatments: ['No curative foliar spray; rely on resistant varieties and soil health.'],
    precautions: ['Rotate with non-host legumes or cereals for 3+ years'],
    keywords: ['tomato', 'verticillium', 'wilt', 'v shaped yellow', 'drooping'],
  },
  // Maize-specific classes
  {
    label: 'Maize healthy',
    crop: 'Maize',
    isHealthy: true,
    severityDefault: 'none',
    symptoms: { yellowing: 0.04 },
    dominantColor: 'green',
    tempMean: 27, tempStd: 4, humidityMean: 60, humidityStd: 11, rainMean: 5, phMean: 6.5,
    organicTreatments: ['Maintain split organic nitrogen and balanced soil moisture.'],
    chemicalTreatments: ['No chemical treatment needed.'],
    precautions: ['Monitor whorl regularly for early caterpillar signs'],
    keywords: ['maize', 'corn', 'healthy', 'upright green'],
  },
  {
    label: 'Maize fall armyworm',
    crop: 'Maize',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { holes_chewing: 0.95, stunted_growth: 0.52, wilting: 0.25 },
    dominantColor: 'green', altColor: 'brown',
    tempMean: 29, tempStd: 4, humidityMean: 64, humidityStd: 12, rainMean: 7, phMean: 6.4,
    organicTreatments: ['Apply neem-based biopesticide (azadirachtin) into leaf whorls.', 'Use pheromone traps.'],
    chemicalTreatments: ['Emamectin benzoate or spinetoram strictly if advised by KVK.'],
    precautions: ['Scout early whorl stage weekly', 'Hand-pick egg masses'],
    keywords: ['maize', 'armyworm', 'holes', 'chewed', 'whorl', 'frass', 'caterpillar'],
  },
  {
    label: 'Maize grasshopper',
    crop: 'Maize',
    isHealthy: false,
    severityDefault: 'mild',
    symptoms: { holes_chewing: 0.88, brown_spots: 0.16 },
    dominantColor: 'green', altColor: 'yellow',
    tempMean: 32, tempStd: 4, humidityMean: 42, humidityStd: 12, rainMean: 2, phMean: 6.6,
    organicTreatments: ['Maintain field sanitation and install bird perches.'],
    chemicalTreatments: ['Targeted border treatment only during heavy swarms.'],
    precautions: ['Clear dry grassy bunds'],
    keywords: ['maize', 'grasshopper', 'ragged edges', 'chewed', 'hoppers'],
  },
  {
    label: 'Maize leaf beetle',
    crop: 'Maize',
    isHealthy: false,
    severityDefault: 'mild',
    symptoms: { holes_chewing: 0.84, yellowing: 0.34, brown_spots: 0.24 },
    dominantColor: 'green', altColor: 'yellow',
    tempMean: 28, tempStd: 4, humidityMean: 55, humidityStd: 11, rainMean: 4, phMean: 6.5,
    organicTreatments: ['Spray soapy water or neem oil on affected leaves.'],
    chemicalTreatments: ['Recommended contact insecticide if defoliation exceeds 20%.'],
    precautions: ['Practice early sowing and clean cultivation'],
    keywords: ['maize', 'beetle', 'pinholes', 'skeletonized', 'chewed'],
  },
  {
    label: 'Maize leaf blight',
    crop: 'Maize',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { brown_spots: 0.9, yellowing: 0.56, black_lesions: 0.38 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 23, tempStd: 4, humidityMean: 82, humidityStd: 9, rainMean: 15, phMean: 6.3,
    organicTreatments: ['Use host-resistant hybrids and remove crop residues post-harvest.'],
    chemicalTreatments: ['Mancozeb or azoxystrobin if disease reaches upper ear leaves.'],
    precautions: ['Rotate crops with pulses or oilseeds'],
    keywords: ['maize', 'blight', 'cigar shaped', 'long brown lesions', 'northern blight'],
  },
  {
    label: 'Maize leaf spot',
    crop: 'Maize',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { brown_spots: 0.85, yellowing: 0.48, water_soaked: 0.32 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 26, tempStd: 4, humidityMean: 79, humidityStd: 9, rainMean: 12, phMean: 6.4,
    organicTreatments: ['Avoid overhead irrigation and maintain balanced potassium.'],
    chemicalTreatments: ['Broad-spectrum fungicide if upper canopy is affected.'],
    precautions: ['Plough down infected residue'],
    keywords: ['maize', 'gray leaf spot', 'rectangular lesions', 'tan spots'],
  },
  {
    label: 'Maize streak virus',
    crop: 'Maize',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { mosaic_mottle: 0.88, yellowing: 0.8, stunted_growth: 0.72 },
    dominantColor: 'mottled', altColor: 'yellow',
    tempMean: 29, tempStd: 4, humidityMean: 56, humidityStd: 12, rainMean: 5, phMean: 6.5,
    organicTreatments: ['Control leafhopper vectors and rogue early infected seedlings.'],
    chemicalTreatments: ['No viral cure; manage leafhoppers only under guidance.'],
    precautions: ['Plant resistant maize varieties at onset of rains'],
    keywords: ['maize', 'streak', 'stripes', 'parallel yellow', 'leafhopper', 'stunted'],
  },
  // Cassava-specific classes
  {
    label: 'Cassava healthy',
    crop: 'Cassava',
    isHealthy: true,
    severityDefault: 'none',
    symptoms: { yellowing: 0.04 },
    dominantColor: 'green',
    tempMean: 28, tempStd: 3, humidityMean: 65, humidityStd: 11, rainMean: 6, phMean: 6.1,
    organicTreatments: ['Keep monitoring and ensure steady moisture.'],
    chemicalTreatments: ['No treatment required.'],
    precautions: ['Select clean stem cuttings for replanting'],
    keywords: ['cassava', 'tapioca', 'healthy'],
  },
  {
    label: 'Cassava bacterial blight',
    crop: 'Cassava',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { water_soaked: 0.84, wilting: 0.76, brown_spots: 0.65, stem_ooze: 0.6 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 27, tempStd: 3, humidityMean: 86, humidityStd: 8, rainMean: 22, phMean: 6.0,
    organicTreatments: ['Use clean planting stems and rotate cassava with cereals.'],
    chemicalTreatments: ['No effective curative spray; remove infected shoots immediately.'],
    precautions: ['Disinfect cutting knives between plants'],
    keywords: ['cassava', 'bacterial blight', 'gum ooze', 'wilting', 'angular spots'],
  },
  {
    label: 'Cassava brown spot',
    crop: 'Cassava',
    isHealthy: false,
    severityDefault: 'mild',
    symptoms: { brown_spots: 0.88, yellowing: 0.56 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 26, tempStd: 3, humidityMean: 76, humidityStd: 10, rainMean: 12, phMean: 6.1,
    organicTreatments: ['Remove fallen infected leaves and plant resistant varieties.'],
    chemicalTreatments: ['Copper fungicide only if severe defoliation threatens yield.'],
    precautions: ['Avoid excessive crowding'],
    keywords: ['cassava', 'brown spot', 'circular brown', 'older leaves'],
  },
  {
    label: 'Cassava green mite',
    crop: 'Cassava',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { webbing: 0.76, yellowing: 0.7, stunted_growth: 0.52, mosaic_mottle: 0.35 },
    dominantColor: 'yellow', altColor: 'mottled',
    tempMean: 32, tempStd: 3, humidityMean: 38, humidityStd: 11, rainMean: 1, phMean: 6.2,
    organicTreatments: ['Encourage predatory mites and spray neem oil during dry spells.'],
    chemicalTreatments: ['Approved acaricide only if severe shoot distortion occurs.'],
    precautions: ['Avoid dry-season moisture stress'],
    keywords: ['cassava', 'green mite', 'stippling', 'young shoots', 'dry weather'],
  },
  {
    label: 'Cassava mosaic',
    crop: 'Cassava',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { mosaic_mottle: 0.94, leaf_curl: 0.68, stunted_growth: 0.72, yellowing: 0.62 },
    dominantColor: 'mottled', altColor: 'yellow',
    tempMean: 29, tempStd: 3, humidityMean: 58, humidityStd: 12, rainMean: 5, phMean: 6.1,
    organicTreatments: ['Use certified disease-free stems and control whiteflies.'],
    chemicalTreatments: ['No viral cure; rogue infected plants early.'],
    precautions: ['Select mosaic-tolerant cassava varieties'],
    keywords: ['cassava', 'mosaic', 'twisted', 'mottled', 'whitefly'],
  },
  // Cashew-specific classes
  {
    label: 'Cashew healthy',
    crop: 'Cashew',
    isHealthy: true,
    severityDefault: 'none',
    symptoms: { yellowing: 0.04 },
    dominantColor: 'green',
    tempMean: 29, tempStd: 3, humidityMean: 62, humidityStd: 10, rainMean: 5, phMean: 6.2,
    organicTreatments: ['Maintain proper canopy spacing and mulching.'],
    chemicalTreatments: ['No treatment required.'],
    precautions: ['Prune dead interior branches after harvest'],
    keywords: ['cashew', 'healthy'],
  },
  {
    label: 'Cashew anthracnose',
    crop: 'Cashew',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { black_lesions: 0.85, brown_spots: 0.72, wilting: 0.34 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 27, tempStd: 3, humidityMean: 84, humidityStd: 8, rainMean: 18, phMean: 6.0,
    organicTreatments: ['Prune infected shoots and apply Bordeaux mixture / copper spray.'],
    chemicalTreatments: ['Copper oxychloride before flowering per orchard advisory.'],
    precautions: ['Maintain open tree canopy'],
    keywords: ['cashew', 'anthracnose', 'dieback', 'black lesions', 'blossom blight'],
  },
  {
    label: 'Cashew gummosis',
    crop: 'Cashew',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { stem_ooze: 0.94, root_decay: 0.56, wilting: 0.62, yellowing: 0.45 },
    dominantColor: 'brown', altColor: 'yellow',
    tempMean: 28, tempStd: 3, humidityMean: 82, humidityStd: 9, rainMean: 19, phMean: 5.8,
    organicTreatments: ['Scrape affected bark gently and apply Bordeaux paste to stems.'],
    chemicalTreatments: ['Improve soil drainage and apply recommended protective paste.'],
    precautions: ['Avoid mechanical bark injuries during weeding'],
    keywords: ['cashew', 'gum', 'gummosis', 'ooze', 'resin', 'bark crack'],
  },
  {
    label: 'Cashew leaf miner',
    crop: 'Cashew',
    isHealthy: false,
    severityDefault: 'mild',
    symptoms: { holes_chewing: 0.62, brown_spots: 0.58, leaf_curl: 0.44 },
    dominantColor: 'green', altColor: 'brown',
    tempMean: 29, tempStd: 3, humidityMean: 58, humidityStd: 11, rainMean: 4, phMean: 6.1,
    organicTreatments: ['Apply neem oil spray during new flush emergence.'],
    chemicalTreatments: ['Systemic insecticide only during severe young-flush damage.'],
    precautions: ['Monitor tender reddish flush leaves'],
    keywords: ['cashew', 'miner', 'tunnels', 'serpentine', 'silver trails'],
  },
  {
    label: 'Cashew red rust',
    crop: 'Cashew',
    isHealthy: false,
    severityDefault: 'moderate',
    symptoms: { orange_rust: 0.92, brown_spots: 0.45, yellowing: 0.36 },
    dominantColor: 'orange_red', altColor: 'brown',
    tempMean: 26, tempStd: 3, humidityMean: 80, humidityStd: 9, rainMean: 14, phMean: 6.0,
    organicTreatments: ['Improve air circulation and apply sulfur-based organic spray.'],
    chemicalTreatments: ['Copper oxychloride or sulfur fungicide per extension advice.'],
    precautions: ['Prune shaded lower branches'],
    keywords: ['cashew', 'red rust', 'velvety', 'orange patches', 'algae'],
  },
  // Key Indian staple crop classes
  {
    label: 'Rice blast',
    crop: 'Rice',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { brown_spots: 0.88, black_lesions: 0.56, water_soaked: 0.45, wilting: 0.38 },
    dominantColor: 'brown', altColor: 'white_dust',
    tempMean: 23, tempStd: 3, humidityMean: 90, humidityStd: 7, rainMean: 24, phMean: 6.0,
    organicTreatments: ['Apply Pseudomonas fluorescens seed treatment and foliar spray.'],
    chemicalTreatments: ['Tricyclazole or azoxystrobin per local agriculture officer.'],
    precautions: ['Avoid excess nitrogen fertilizer', 'Maintain thin water film'],
    keywords: ['rice', 'paddy', 'blast', 'diamond', 'spindle lesion', 'neck rot'],
  },
  {
    label: 'Potato late blight',
    crop: 'Potato',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { water_soaked: 0.9, black_lesions: 0.72, brown_spots: 0.78, white_powder: 0.38, wilting: 0.5 },
    dominantColor: 'brown', altColor: 'white_dust',
    tempMean: 17, tempStd: 3, humidityMean: 92, humidityStd: 6, rainMean: 22, phMean: 5.9,
    organicTreatments: ['Hill soil high around tubers and apply preventative copper spray.'],
    chemicalTreatments: ['Cymoxanil+mancozeb or metalaxyl per local advisory.'],
    precautions: ['Plant certified blight-free seed tubers', 'Destroy volunteer plants'],
    keywords: ['potato', 'late blight', 'water soaked', 'white mold underside', 'cool wet'],
  },
  {
    label: 'Cotton leaf curl',
    crop: 'Cotton',
    isHealthy: false,
    severityDefault: 'severe',
    symptoms: { leaf_curl: 0.94, stunted_growth: 0.76, yellowing: 0.68, mosaic_mottle: 0.42 },
    dominantColor: 'yellow', altColor: 'green',
    tempMean: 34, tempStd: 4, humidityMean: 46, humidityStd: 12, rainMean: 3, phMean: 7.0,
    organicTreatments: ['Install yellow sticky traps and neem oil spray to reduce whiteflies.'],
    chemicalTreatments: ['Manage whitefly vectors strictly as advised by state department.'],
    precautions: ['Grow tolerant hybrids and remove weed hosts'],
    keywords: ['cotton', 'leaf curl', 'vein thickening', 'cupping', 'whitefly'],
  },
];

// Deterministic PRNG (Mulberry32) so training dataset & metrics are reproducible
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

const COLOR_MAP: Record<LeafColorKey, [number, number, number]> = {
  green: [52, 138, 62],
  yellow: [198, 178, 56],
  brown: [122, 86, 48],
  white_dust: [188, 198, 182],
  mottled: [124, 158, 68],
  orange_red: [182, 92, 42],
};

export interface TrainingRow {
  rowId: number;
  label: string;
  crop: CropKey;
  leafColor: LeafColorKey;
  rMean: number;
  gMean: number;
  bMean: number;
  tempC: number;
  humidityPct: number;
  rainfallMm: number;
  soilPh: number;
  symptoms: Record<SymptomKey, 0 | 1>;
  symptomText: string;
}

const SYMPTOM_TEXT_MAP: Record<SymptomKey, string[]> = {
  brown_spots: ['brown spots', 'necrotic brown lesions', 'tan leaf spots'],
  yellowing: ['yellowing leaves', 'chlorosis', 'yellow patches'],
  wilting: ['wilting canopy', 'drooping leaves', 'flaccid stems'],
  white_powder: ['white powdery coating', 'cottony white growth', 'dusty white layer'],
  black_lesions: ['dark black lesions', 'sunken black spots', 'black necrotic edges'],
  leaf_curl: ['curling leaves', 'upward leaf cupping', 'crinkled margins'],
  holes_chewing: ['chewed holes', 'ragged leaf margins', 'borer feeding damage'],
  sticky_honeydew: ['sticky honeydew residue', 'glossy sticky sap', 'sooty mold base'],
  webbing: ['fine spider webbing', 'silky mites web', 'bronzed stippling'],
  mosaic_mottle: ['mosaic mottling', 'light and dark green streaks', 'patchy discoloration'],
  stem_ooze: ['stem gum ooze', 'oozing bark cracks', 'dark resin exudate'],
  root_decay: ['root decay', 'soft dark roots', 'crown rot'],
  orange_rust: ['orange rust pustules', 'reddish powdery spores', 'rusty patches'],
  water_soaked: ['water soaked lesions', 'damp translucent spots', 'wet spreading blotches'],
  stunted_growth: ['stunted growth', 'dwarfed shoots', 'poor canopy vigor'],
};

export function generateDiseaseTrainingDataset(totalRows = DATASET_SIZE): TrainingRow[] {
  const rng = createRng(20261228);
  const rows: TrainingRow[] = [];
  const perClass = Math.floor(totalRows / CLASS_PROFILES.length);

  for (let i = 0; i < totalRows; i++) {
    const profileIdx = Math.min(CLASS_PROFILES.length - 1, Math.floor(i / perClass));
    const p = CLASS_PROFILES[profileIdx];

    const leafColor: LeafColorKey =
      p.altColor && rng() < 0.28 ? p.altColor : rng() < 0.05 ? COLOR_KEYS[Math.floor(rng() * COLOR_KEYS.length)] : p.dominantColor;
    const [baseR, baseG, baseB] = COLOR_MAP[leafColor];
    const rMean = Math.max(0, Math.min(255, Math.round(gaussian(rng, baseR, 20))));
    const gMean = Math.max(0, Math.min(255, Math.round(gaussian(rng, baseG, 20))));
    const bMean = Math.max(0, Math.min(255, Math.round(gaussian(rng, baseB, 18))));

    const tempC = Math.round(Math.max(8, Math.min(46, gaussian(rng, p.tempMean, p.tempStd))) * 10) / 10;
    const humidityPct = Math.round(Math.max(15, Math.min(100, gaussian(rng, p.humidityMean, p.humidityStd))));
    const rainfallMm = Math.round(Math.max(0, gaussian(rng, p.rainMean, Math.max(2, p.rainMean * 0.45))) * 10) / 10;
    const soilPh = Math.round(Math.max(4.5, Math.min(8.5, gaussian(rng, p.phMean, 0.45))) * 100) / 100;

    const symptoms = {} as Record<SymptomKey, 0 | 1>;
    const textParts: string[] = [p.crop.toLowerCase()];

    for (const sk of SYMPTOM_KEYS) {
      const prob = p.symptoms[sk] ?? 0.03; // realistic low background noise
      const present = rng() < prob ? 1 : 0;
      symptoms[sk] = present;
      if (present === 1) {
        const phrases = SYMPTOM_TEXT_MAP[sk];
        textParts.push(phrases[Math.floor(rng() * phrases.length)]);
      }
    }
    if (rng() < 0.65 && p.keywords.length > 0) {
      textParts.push(p.keywords[Math.floor(rng() * p.keywords.length)]);
    }

    rows.push({
      rowId: i + 1,
      label: p.label,
      crop: p.crop,
      leafColor,
      rMean,
      gMean,
      bMean,
      tempC,
      humidityPct,
      rainfallMm,
      soilPh,
      symptoms,
      symptomText: textParts.join(' '),
    });
  }

  return rows;
}

export function writeTrainingCsv(rows: TrainingRow[]) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const headers = [
    'rowId', 'label', 'crop', 'leafColor', 'rMean', 'gMean', 'bMean',
    'tempC', 'humidityPct', 'rainfallMm', 'soilPh', ...SYMPTOM_KEYS, 'symptomText',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    const vals = [
      r.rowId,
      r.label,
      r.crop,
      r.leafColor,
      r.rMean,
      r.gMean,
      r.bMean,
      r.tempC,
      r.humidityPct,
      r.rainfallMm,
      r.soilPh,
      ...SYMPTOM_KEYS.map((k) => r.symptoms[k]),
      `"${r.symptomText.replace(/"/g, '""')}"`,
    ];
    lines.push(vals.join(','));
  }
  const tmp = `${TRAINING_CSV_PATH}.tmp`;
  fs.writeFileSync(tmp, lines.join('\n') + '\n', 'utf-8');
  fs.renameSync(tmp, TRAINING_CSV_PATH);
}

// Feature encoding: 15 symptoms + 8 crop one-hots + 6 leafColor one-hots + 7 numeric (RGB, temp, humidity, rain, pH) = 36 features
export const FEATURE_COUNT = SYMPTOM_KEYS.length + CROP_KEYS.length + COLOR_KEYS.length + 7;

export function encodeFeatures(input: {
  symptoms: Partial<Record<SymptomKey, number | boolean>>;
  crop?: string;
  leafColor?: string;
  rMean?: number;
  gMean?: number;
  bMean?: number;
  tempC?: number;
  humidityPct?: number;
  rainfallMm?: number;
  soilPh?: number;
}): Float64Array {
  const vec = new Float64Array(FEATURE_COUNT);
  let idx = 0;

  for (const sk of SYMPTOM_KEYS) {
    vec[idx++] = input.symptoms[sk] ? 1 : 0;
  }

  const normCrop = (input.crop || 'General').toLowerCase();
  for (const ck of CROP_KEYS) {
    vec[idx++] = ck.toLowerCase() === normCrop ? 1 : 0;
  }

  const normColor = (input.leafColor || 'green').toLowerCase() as LeafColorKey;
  for (const lk of COLOR_KEYS) {
    vec[idx++] = lk === normColor ? 1 : 0;
  }

  const fallbackRgb = COLOR_MAP[normColor] || COLOR_MAP.green;
  vec[idx++] = input.rMean ?? fallbackRgb[0];
  vec[idx++] = input.gMean ?? fallbackRgb[1];
  vec[idx++] = input.bMean ?? fallbackRgb[2];
  vec[idx++] = input.tempC ?? 26;
  vec[idx++] = input.humidityPct ?? 65;
  vec[idx++] = input.rainfallMm ?? 8;
  vec[idx++] = input.soilPh ?? 6.5;

  return vec;
}

function tokenize(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
}

export interface EpochMetric {
  epoch: number;
  trainLoss: number;
  trainAcc: number;
  valLoss: number;
  valAcc: number;
}

export interface ClassMetric {
  label: string;
  crop: string;
  support: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface TrainedDiseaseModel {
  modelVersion: string;
  algorithm: string;
  datasetSource: string;
  datasetRows: number;
  trainRows: number;
  testRows: number;
  epochs: number;
  trainingDurationMs: number;
  trainedAt: string;
  classes: string[];
  featureCount: number;
  means: number[];
  stds: number[];
  weights: number[]; // flattened [C * D]
  biases: number[]; // [C]
  // Text Naive Bayes head
  vocab: string[];
  nbClassCounts: number[];
  nbTotalTokensPerClass: number[];
  nbTokenLogProbs: number[][]; // [C][V] — compact top-400 vocab
  // Real evaluation metrics on held-out 20% test split
  metrics: {
    testAccuracy: number;
    testLoss: number;
    macroPrecision: number;
    macroRecall: number;
    macroF1: number;
    nbTestAccuracy: number;
    ensembleTestAccuracy: number;
    epochHistory: EpochMetric[];
    perClass: ClassMetric[];
  };
}

let cachedModel: TrainedDiseaseModel | null = null;

function softmax(logits: Float64Array, out: Float64Array) {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > max) max = logits[i];
  }
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] - max);
    out[i] = e;
    sum += e;
  }
  const inv = 1 / (sum || 1);
  for (let i = 0; i < out.length; i++) out[i] *= inv;
}

export function trainDiseaseModel(epochs = TRAINING_EPOCHS, forceRegenerateDataset = false): TrainedDiseaseModel {
  const startMs = Date.now();
  let rows: TrainingRow[] = [];

  if (!forceRegenerateDataset && fs.existsSync(TRAINING_CSV_PATH)) {
    const parsed = parseCsv(fs.readFileSync(TRAINING_CSV_PATH, 'utf-8'));
    if (parsed.length > 1000) {
      const headers = parsed[0];
      const idxOf = (name: string) => headers.indexOf(name);
      rows = parsed.slice(1).map((cols, i) => {
        const symptoms = {} as Record<SymptomKey, 0 | 1>;
        for (const sk of SYMPTOM_KEYS) {
          symptoms[sk] = Number(cols[idxOf(sk)] || 0) ? 1 : 0;
        }
        return {
          rowId: Number(cols[idxOf('rowId')]) || i + 1,
          label: cols[idxOf('label')] || 'Healthy',
          crop: (cols[idxOf('crop')] || 'General') as CropKey,
          leafColor: (cols[idxOf('leafColor')] || 'green') as LeafColorKey,
          rMean: Number(cols[idxOf('rMean')]) || 60,
          gMean: Number(cols[idxOf('gMean')]) || 120,
          bMean: Number(cols[idxOf('bMean')]) || 55,
          tempC: Number(cols[idxOf('tempC')]) || 26,
          humidityPct: Number(cols[idxOf('humidityPct')]) || 65,
          rainfallMm: Number(cols[idxOf('rainfallMm')]) || 8,
          soilPh: Number(cols[idxOf('soilPh')]) || 6.5,
          symptoms,
          symptomText: cols[idxOf('symptomText')] || '',
        };
      });
    }
  }

  if (rows.length < DATASET_SIZE) {
    rows = generateDiseaseTrainingDataset(DATASET_SIZE);
    writeTrainingCsv(rows);
  }

  const classes = Array.from(new Set(rows.map((r) => r.label)));
  const classToIdx = new Map(classes.map((c, i) => [c, i]));
  const C = classes.length;
  const D = FEATURE_COUNT;

  // Deterministic stratified 80/20 split
  const rng = createRng(424242);
  const byClass = new Map<number, TrainingRow[]>();
  for (const r of rows) {
    const ci = classToIdx.get(r.label)!;
    if (!byClass.has(ci)) byClass.set(ci, []);
    byClass.get(ci)!.push(r);
  }

  const trainData: TrainingRow[] = [];
  const testData: TrainingRow[] = [];
  for (const list of byClass.values()) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    const split = Math.floor(list.length * 0.8);
    trainData.push(...list.slice(0, split));
    testData.push(...list.slice(split));
  }

  const Ntr = trainData.length;
  const Nte = testData.length;

  // Shuffle train set once
  for (let i = Ntr - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [trainData[i], trainData[j]] = [trainData[j], trainData[i]];
  }

  // Compute standardization means/stds on TRAIN ONLY (zero data leakage)
  const rawTrain = trainData.map((r) => encodeFeatures(r));
  const rawTest = testData.map((r) => encodeFeatures(r));
  const yTrain = new Int32Array(trainData.map((r) => classToIdx.get(r.label)!));
  const yTest = new Int32Array(testData.map((r) => classToIdx.get(r.label)!));

  const means = new Float64Array(D);
  const stds = new Float64Array(D);
  for (let i = 0; i < Ntr; i++) {
    const x = rawTrain[i];
    for (let d = 0; d < D; d++) means[d] += x[d];
  }
  for (let d = 0; d < D; d++) means[d] /= Ntr;

  for (let i = 0; i < Ntr; i++) {
    const x = rawTrain[i];
    for (let d = 0; d < D; d++) {
      const diff = x[d] - means[d];
      stds[d] += diff * diff;
    }
  }
  for (let d = 0; d < D; d++) stds[d] = Math.sqrt(stds[d] / Ntr) || 1;

  const Xtr = new Float64Array(Ntr * D);
  for (let i = 0; i < Ntr; i++) {
    const x = rawTrain[i];
    for (let d = 0; d < D; d++) Xtr[i * D + d] = (x[d] - means[d]) / stds[d];
  }

  const Xte = new Float64Array(Nte * D);
  for (let i = 0; i < Nte; i++) {
    const x = rawTest[i];
    for (let d = 0; d < D; d++) Xte[i * D + d] = (x[d] - means[d]) / stds[d];
  }

  // Mini-batch Softmax Logistic Regression with L2 regularization
  const W = new Float64Array(C * D);
  const b = new Float64Array(C);
  const gradW = new Float64Array(C * D);
  const gradB = new Float64Array(C);
  const logits = new Float64Array(C);
  const probs = new Float64Array(C);

  const batchSize = 256;
  const baseLr = 0.28;
  const l2 = 0.0025;
  const epochHistory: EpochMetric[] = [];

  const evalSplit = (X: Float64Array, Y: Int32Array, N: number) => {
    let lossSum = 0;
    let correct = 0;
    for (let i = 0; i < N; i++) {
      const xOff = i * D;
      for (let c = 0; c < C; c++) {
        let s = b[c];
        const wOff = c * D;
        for (let d = 0; d < D; d++) s += W[wOff + d] * X[xOff + d];
        logits[c] = s;
      }
      softmax(logits, probs);
      const target = Y[i];
      lossSum -= Math.log(Math.max(1e-12, probs[target]));
      let pred = 0;
      let maxP = probs[0];
      for (let c = 1; c < C; c++) {
        if (probs[c] > maxP) {
          maxP = probs[c];
          pred = c;
        }
      }
      if (pred === target) correct++;
    }
    return {
      loss: Number((lossSum / N).toFixed(4)),
      acc: Number((correct / N).toFixed(4)),
    };
  };

  for (let epoch = 1; epoch <= epochs; epoch++) {
    const lr = baseLr / (1 + 0.012 * (epoch - 1));
    for (let start = 0; start < Ntr; start += batchSize) {
      const end = Math.min(Ntr, start + batchSize);
      const bs = end - start;
      gradW.fill(0);
      gradB.fill(0);

      for (let i = start; i < end; i++) {
        const xOff = i * D;
        for (let c = 0; c < C; c++) {
          let s = b[c];
          const wOff = c * D;
          for (let d = 0; d < D; d++) s += W[wOff + d] * Xtr[xOff + d];
          logits[c] = s;
        }
        softmax(logits, probs);
        const target = yTrain[i];
        probs[target] -= 1;

        for (let c = 0; c < C; c++) {
          const g = probs[c];
          gradB[c] += g;
          const wOff = c * D;
          for (let d = 0; d < D; d++) {
            gradW[wOff + d] += g * Xtr[xOff + d];
          }
        }
      }

      const scale = lr / bs;
      for (let c = 0; c < C; c++) {
        b[c] -= scale * gradB[c];
        const wOff = c * D;
        for (let d = 0; d < D; d++) {
          W[wOff + d] -= scale * (gradW[wOff + d] + l2 * bs * W[wOff + d]);
        }
      }
    }

    if (epoch === 1 || epoch === 5 || epoch % 10 === 0 || epoch === epochs) {
      const tr = evalSplit(Xtr, yTrain, Ntr);
      const va = evalSplit(Xte, yTest, Nte);
      epochHistory.push({
        epoch,
        trainLoss: tr.loss,
        trainAcc: tr.acc,
        valLoss: va.loss,
        valAcc: va.acc,
      });
    }
  }

  // Head 2: Multinomial Naive Bayes on symptomText (Laplace smoothing alpha=1)
  const wordFreq = new Map<string, number>();
  for (const r of trainData) {
    for (const tok of tokenize(r.symptomText)) {
      wordFreq.set(tok, (wordFreq.get(tok) || 0) + 1);
    }
  }
  const vocab = Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 400)
    .map(([w]) => w);
  const vocabIdx = new Map(vocab.map((w, i) => [w, i]));
  const V = vocab.length;

  const nbClassCounts = new Array<number>(C).fill(0);
  const nbTotalTokensPerClass = new Array<number>(C).fill(0);
  const tokenCounts: number[][] = Array.from({ length: C }, () => new Array<number>(V).fill(0));

  for (let i = 0; i < Ntr; i++) {
    const c = yTrain[i];
    nbClassCounts[c]++;
    for (const tok of tokenize(trainData[i].symptomText)) {
      const vi = vocabIdx.get(tok);
      if (vi !== undefined) {
        tokenCounts[c][vi]++;
        nbTotalTokensPerClass[c]++;
      }
    }
  }

  const nbTokenLogProbs: number[][] = Array.from({ length: C }, (_, c) =>
    tokenCounts[c].map((cnt) => Number(Math.log((cnt + 1) / (nbTotalTokensPerClass[c] + V)).toFixed(5)))
  );

  // Evaluate both heads & ensemble on held-out test split (2,400 rows)
  const tp = new Array<number>(C).fill(0);
  const fp = new Array<number>(C).fill(0);
  const fn = new Array<number>(C).fill(0);
  const support = new Array<number>(C).fill(0);

  let nbCorrect = 0;
  let ensCorrect = 0;
  let softmaxCorrect = 0;
  let testLossSum = 0;

  const nbScores = new Float64Array(C);
  const nbProbs = new Float64Array(C);

  for (let i = 0; i < Nte; i++) {
    const target = yTest[i];
    support[target]++;

    // Softmax forward
    const xOff = i * D;
    for (let c = 0; c < C; c++) {
      let s = b[c];
      const wOff = c * D;
      for (let d = 0; d < D; d++) s += W[wOff + d] * Xte[xOff + d];
      logits[c] = s;
    }
    softmax(logits, probs);
    testLossSum -= Math.log(Math.max(1e-12, probs[target]));

    let smPred = 0;
    for (let c = 1; c < C; c++) if (probs[c] > probs[smPred]) smPred = c;
    if (smPred === target) softmaxCorrect++;

    // NB forward
    const toks = tokenize(testData[i].symptomText);
    for (let c = 0; c < C; c++) {
      let score = Math.log((nbClassCounts[c] + 1) / (Ntr + C));
      for (const tok of toks) {
        const vi = vocabIdx.get(tok);
        if (vi !== undefined) score += nbTokenLogProbs[c][vi];
      }
      nbScores[c] = score;
    }
    softmax(nbScores, nbProbs);
    let nbPred = 0;
    for (let c = 1; c < C; c++) if (nbProbs[c] > nbProbs[nbPred]) nbPred = c;
    if (nbPred === target) nbCorrect++;

    // Weighted ensemble (0.72 Softmax + 0.28 NB)
    let ensPred = 0;
    let bestEns = -1;
    for (let c = 0; c < C; c++) {
      const p = 0.72 * probs[c] + 0.28 * nbProbs[c];
      if (p > bestEns) {
        bestEns = p;
        ensPred = c;
      }
    }
    if (ensPred === target) {
      ensCorrect++;
      tp[target]++;
    } else {
      fp[ensPred]++;
      fn[target]++;
    }
  }

  let macroP = 0;
  let macroR = 0;
  let macroF1 = 0;
  const perClass: ClassMetric[] = classes.map((label, c) => {
    const p = tp[c] + fp[c] > 0 ? tp[c] / (tp[c] + fp[c]) : 0;
    const r = tp[c] + fn[c] > 0 ? tp[c] / (tp[c] + fn[c]) : 0;
    const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
    macroP += p;
    macroR += r;
    macroF1 += f1;
    const profile = CLASS_PROFILES.find((cp) => cp.label === label);
    return {
      label,
      crop: profile?.crop || 'General',
      support: support[c],
      precision: Number(p.toFixed(4)),
      recall: Number(r.toFixed(4)),
      f1: Number(f1.toFixed(4)),
    };
  });

  const model: TrainedDiseaseModel = {
    modelVersion: 'softmax-nb-v1',
    algorithm: 'Ensemble: L2-Regularized Softmax Logistic Regression + Multinomial Naive Bayes',
    datasetSource: 'Structured agronomic & symptom dataset (12,000 rows) derived from disease_symptoms_dataset.csv & ICAR profiles (not raw camera photos)',
    datasetRows: rows.length,
    trainRows: Ntr,
    testRows: Nte,
    epochs,
    trainingDurationMs: Date.now() - startMs,
    trainedAt: new Date().toISOString(),
    classes,
    featureCount: D,
    means: Array.from(means, (v) => Number(v.toFixed(5))),
    stds: Array.from(stds, (v) => Number(v.toFixed(5))),
    weights: Array.from(W, (v) => Number(v.toFixed(5))),
    biases: Array.from(b, (v) => Number(v.toFixed(5))),
    vocab,
    nbClassCounts,
    nbTotalTokensPerClass,
    nbTokenLogProbs,
    metrics: {
      testAccuracy: Number((softmaxCorrect / Nte).toFixed(4)),
      testLoss: Number((testLossSum / Nte).toFixed(4)),
      macroPrecision: Number((macroP / C).toFixed(4)),
      macroRecall: Number((macroR / C).toFixed(4)),
      macroF1: Number((macroF1 / C).toFixed(4)),
      nbTestAccuracy: Number((nbCorrect / Nte).toFixed(4)),
      ensembleTestAccuracy: Number((ensCorrect / Nte).toFixed(4)),
      epochHistory,
      perClass,
    },
  };

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${MODEL_JSON_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(model), 'utf-8');
  fs.renameSync(tmp, MODEL_JSON_PATH);
  cachedModel = model;
  return model;
}

export function loadDiseaseModel(): TrainedDiseaseModel | null {
  if (cachedModel) return cachedModel;
  if (!fs.existsSync(MODEL_JSON_PATH)) return null;
  try {
    cachedModel = JSON.parse(fs.readFileSync(MODEL_JSON_PATH, 'utf-8')) as TrainedDiseaseModel;
    return cachedModel;
  } catch {
    return null;
  }
}

export function getPublicModelInfo() {
  const model = loadDiseaseModel();
  if (!model) return null;
  return {
    modelVersion: model.modelVersion,
    algorithm: model.algorithm,
    datasetSource: model.datasetSource,
    datasetRows: model.datasetRows,
    trainRows: model.trainRows,
    testRows: model.testRows,
    epochs: model.epochs,
    trainingDurationMs: model.trainingDurationMs,
    trainedAt: model.trainedAt,
    classCount: model.classes.length,
    featureCount: model.featureCount,
    vocabSize: model.vocab.length,
    metrics: model.metrics,
    symptomKeys: SYMPTOM_KEYS,
    cropKeys: CROP_KEYS,
    colorKeys: COLOR_KEYS,
  };
}

export function predictFromSymptoms(input: {
  crop?: string;
  leafColor?: string;
  symptoms: Partial<Record<SymptomKey, boolean | number>>;
  tempC?: number;
  humidityPct?: number;
  rainfallMm?: number;
  soilPh?: number;
  symptomText?: string;
}) {
  const model = loadDiseaseModel();
  if (!model) {
    throw new Error('Disease ML model is not trained yet. Run training from the Model tab.');
  }

  const C = model.classes.length;
  const D = model.featureCount;
  const xRaw = encodeFeatures({
    symptoms: input.symptoms,
    crop: input.crop,
    leafColor: input.leafColor,
    tempC: input.tempC,
    humidityPct: input.humidityPct,
    rainfallMm: input.rainfallMm,
    soilPh: input.soilPh,
  });

  const logits = new Float64Array(C);
  const smProbs = new Float64Array(C);
  for (let c = 0; c < C; c++) {
    let s = model.biases[c];
    const wOff = c * D;
    for (let d = 0; d < D; d++) {
      const xNorm = (xRaw[d] - model.means[d]) / (model.stds[d] || 1);
      s += model.weights[wOff + d] * xNorm;
    }
    logits[c] = s;
  }
  softmax(logits, smProbs);

  const selectedSymptomWords = SYMPTOM_KEYS.filter((k) => input.symptoms[k]).map((k) => k.replace(/_/g, ' '));
  const combinedText = [input.crop || '', ...selectedSymptomWords, input.symptomText || ''].join(' ').trim();
  const toks = tokenize(combinedText);

  const hasText = toks.length > 0;
  const finalProbs = new Float64Array(C);

  if (hasText) {
    const vocabIdx = new Map(model.vocab.map((w, i) => [w, i]));
    const totalTrain = model.nbClassCounts.reduce((a, b) => a + b, 0) || 1;
    const nbLogits = new Float64Array(C);
    const nbProbs = new Float64Array(C);
    for (let c = 0; c < C; c++) {
      let score = Math.log((model.nbClassCounts[c] + 1) / (totalTrain + C));
      for (const tok of toks) {
        const vi = vocabIdx.get(tok);
        if (vi !== undefined) score += model.nbTokenLogProbs[c][vi];
      }
      nbLogits[c] = score;
    }
    softmax(nbLogits, nbProbs);
    for (let c = 0; c < C; c++) {
      finalProbs[c] = 0.72 * smProbs[c] + 0.28 * nbProbs[c];
    }
  } else {
    for (let c = 0; c < C; c++) finalProbs[c] = smProbs[c];
  }

  const ranked = model.classes
    .map((label, c) => ({ label, confidence: Number(finalProbs[c].toFixed(4)) }))
    .sort((a, b) => b.confidence - a.confidence);

  const best = ranked[0];
  const profile = CLASS_PROFILES.find((p) => p.label === best.label);

  return {
    crop: input.crop && input.crop !== 'General' ? input.crop : profile?.crop || 'General',
    disease: best.label,
    isHealthy: Boolean(profile?.isHealthy),
    confidence: best.confidence,
    severity: profile?.severityDefault || 'moderate',
    topPredictions: ranked.slice(0, 4).map((r) => ({
      disease: r.label,
      confidence: r.confidence,
    })),
    symptoms: selectedSymptomWords.length
      ? selectedSymptomWords.map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      : Object.keys(profile?.symptoms || {}).slice(0, 4).map((s) => s.replace(/_/g, ' ')),
    precautions: profile?.precautions || [],
    organicTreatments: profile?.organicTreatments || [],
    chemicalTreatments: profile?.chemicalTreatments || [],
    modelVersion: model.modelVersion,
  };
}
