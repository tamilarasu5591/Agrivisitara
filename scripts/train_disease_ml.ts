import { trainDiseaseModel, DATASET_SIZE, TRAINING_EPOCHS, TRAINING_CSV_PATH, MODEL_JSON_PATH } from '../server/diseaseMl.ts';

console.log(`Generating/loading ${DATASET_SIZE.toLocaleString()} rows & training for ${TRAINING_EPOCHS} epochs...`);
const model = trainDiseaseModel(TRAINING_EPOCHS, true);

console.log('\n=== Training Complete ===');
console.log(`Dataset CSV:       ${TRAINING_CSV_PATH} (${model.datasetRows.toLocaleString()} rows)`);
console.log(`Model Artifact:    ${MODEL_JSON_PATH}`);
console.log(`Classes:           ${model.classes.length}`);
console.log(`Features:          ${model.featureCount} numeric/binary + ${model.vocab.length} text tokens`);
console.log(`Train/Test Split:  ${model.trainRows.toLocaleString()} / ${model.testRows.toLocaleString()}`);
console.log(`Duration:          ${(model.trainingDurationMs / 1000).toFixed(2)}s`);
console.log(`Holdout Loss:      ${model.metrics.testLoss}`);
console.log(`Softmax Acc:       ${(model.metrics.testAccuracy * 100).toFixed(2)}%`);
console.log(`Naive Bayes Acc:   ${(model.metrics.nbTestAccuracy * 100).toFixed(2)}%`);
console.log(`Ensemble Acc:      ${(model.metrics.ensembleTestAccuracy * 100).toFixed(2)}%`);
console.log(`Macro F1 Score:    ${(model.metrics.macroF1 * 100).toFixed(2)}%`);
console.log('\nEpoch Curve:');
for (const ep of model.metrics.epochHistory) {
  console.log(
    `  Epoch ${String(ep.epoch).padStart(3)} | trainLoss=${ep.trainLoss.toFixed(4)} trainAcc=${(ep.trainAcc * 100).toFixed(1)}% | valLoss=${ep.valLoss.toFixed(4)} valAcc=${(ep.valAcc * 100).toFixed(1)}%`
  );
}
