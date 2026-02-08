const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json());

// Load regulations
let regulations = [];
try {
  const data = fs.readFileSync(path.join(__dirname, 'knowledge-base', 'regulations.json'), 'utf8');
  regulations = JSON.parse(data).regulations;
  console.log(`✓ Loaded ${regulations.length} regulations`);
} catch (error) {
  console.error('Failed to load regulations:', error.message);
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'operational', regulations: regulations.length });
});

app.get('/api/regulations', (req, res) => {
  res.json(regulations);
});

app.post('/api/analyze', (req, res) => {
  try {
    const { useCase, jurisdictions, dataTypes, decisionImpact, industry, dataVolume } = req.body;

    if (!useCase || !jurisdictions || !dataTypes || !decisionImpact || !industry || !dataVolume) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Match regulations
    const matchingRegulations = regulations.filter(reg => {
      const jurisdictionMatch = jurisdictions.includes(reg.jurisdiction);
      const useCaseMatch = reg.applicableUseCases?.includes(useCase);
      const dataTypeMatch = dataTypes.some(dt => 
        reg.applicableDataTypes?.some(regDt => dt.includes(regDt) || regDt.includes(dt))
      );
      return jurisdictionMatch && (useCaseMatch || dataTypeMatch);
    });

    // Calculate risk score
    const riskAnalysis = calculateRiskScore({
      matchingRegulations,
      decisionImpact,
      dataVolume,
      dataTypes,
      jurisdictions
    });

    // Generate recommendations
    const recommendations = generateRecommendations({
      matchingRegulations,
      useCase,
      dataVolume,
      decisionImpact,
      industry
    });

    res.json({
      riskScore: riskAnalysis.totalScore,
      riskLevel: riskAnalysis.riskLevel,
      riskBreakdown: riskAnalysis.breakdown,
      matchingRegulations: matchingRegulations.map(reg => ({
        id: reg.id,
        name: reg.name,
        jurisdiction: reg.jurisdiction,
        category: reg.category,
        riskLevel: reg.riskLevel,
        penalties: reg.penalties,
        executiveSummary: reg.executiveSummary,
        keyRequirements: reg.keyRequirements
      })),
      recommendations,
      summary: `${riskAnalysis.riskLevel} risk identified for ${useCase} across ${jurisdictions.length} jurisdiction(s)`
    });
  } catch (error) {
    console.error('Analysis error:', error);
    res.status(500).json({ error: 'Analysis failed' });
  }
});

// SOPHISTICATED RISK SCORING RUBRIC
function calculateRiskScore({ matchingRegulations, decisionImpact, dataVolume, dataTypes, jurisdictions }) {
  const breakdown = {
    regulatoryComplexity: { score: 0, weight: 30, explanation: '' },
    decisionImpactScore: { score: 0, weight: 25, explanation: '' },
    dataVolumeScore: { score: 0, weight: 20, explanation: '' },
    dataSensitivityScore: { score: 0, weight: 15, explanation: '' },
    jurisdictionalScore: { score: 0, weight: 10, explanation: '' }
  };

  // 1. Regulatory Complexity (30%)
  const regCount = matchingRegulations.length;
  const highRiskRegs = matchingRegulations.filter(r => r.riskLevel === 'high').length;
  const aiSpecificRegs = matchingRegulations.filter(r => r.category === 'ai_specific').length;
  
  let regScore = Math.min(30, (regCount * 5) + (highRiskRegs * 5) + (aiSpecificRegs * 3));
  breakdown.regulatoryComplexity.score = regScore;
  breakdown.regulatoryComplexity.explanation = `${regCount} regulation(s) applicable (${highRiskRegs} high-risk, ${aiSpecificRegs} AI-specific). Multiple regulations increase compliance complexity.`;

  // 2. Decision Impact (25%)
  const impactScores = {
    minimal: { score: 5, desc: 'Minimal impact on individuals - informational only' },
    moderate: { score: 12, desc: 'Moderate impact - influences but does not determine outcomes' },
    major_economic: { score: 20, desc: 'Major economic impact - significantly affects financial decisions' },
    life_altering: { score: 25, desc: 'Life-altering impact - affects fundamental rights, health, or freedom' }
  };
  const impact = impactScores[decisionImpact] || impactScores.moderate;
  breakdown.decisionImpactScore.score = impact.score;
  breakdown.decisionImpactScore.explanation = impact.desc;

  // 3. Data Volume (20%)
  const volumeScores = {
    micro: { score: 3, desc: '<1,000 records - limited scale risk' },
    small: { score: 7, desc: '1K-50K records - small-scale operations' },
    medium: { score: 12, desc: '50K-500K records - medium-scale requiring monitoring' },
    large: { score: 17, desc: '500K-5M records - large-scale requiring DPO' },
    very_large: { score: 20, desc: '>5M records - very large-scale with enhanced scrutiny' }
  };
  const volume = volumeScores[dataVolume] || volumeScores.medium;
  breakdown.dataVolumeScore.score = volume.score;
  breakdown.dataVolumeScore.explanation = volume.desc;

  // 4. Data Sensitivity (15%)
  const sensitiveTypes = ['Health Data', 'Biometric Data', 'Financial Data'];
  const sensitiveCount = dataTypes.filter(dt => 
    sensitiveTypes.some(st => dt.includes(st))
  ).length;
  const sensitivityScore = Math.min(15, sensitiveCount * 5);
  breakdown.dataSensitivityScore.score = sensitivityScore;
  breakdown.dataSensitivityScore.explanation = `${sensitiveCount} sensitive data type(s) - special category data requires enhanced protection measures`;

  // 5. Jurisdictional Complexity (10%)
  const jurisdictionScore = Math.min(10, jurisdictions.length * 2);
  breakdown.jurisdictionalScore.score = jurisdictionScore;
  breakdown.jurisdictionalScore.explanation = `${jurisdictions.length} jurisdiction(s) - multi-jurisdictional operations face overlapping compliance requirements`;

  // Calculate weighted total
  const totalScore = Object.values(breakdown).reduce((sum, factor) => sum + factor.score, 0);

  // Determine risk level
  let riskLevel;
  if (totalScore >= 80) riskLevel = 'Critical';
  else if (totalScore >= 60) riskLevel = 'High';
  else if (totalScore >= 40) riskLevel = 'Medium';
  else riskLevel = 'Low';

  return {
    totalScore: Math.round(totalScore),
    riskLevel,
    breakdown
  };
}

// COMPREHENSIVE RECOMMENDATIONS
function generateRecommendations({ matchingRegulations, useCase, dataVolume, decisionImpact, industry }) {
  const recs = [];

  // Critical priority recommendations
  if (decisionImpact === 'major_economic' || decisionImpact === 'life_altering') {
    recs.push({
      priority: 'CRITICAL',
      title: 'Conduct Data Protection Impact Assessment (DPIA)',
      rationale: 'Mandatory for high-risk automated processing under GDPR, DPDPA, and other regulations',
      timeline: '4-6 weeks',
      estimatedCost: '₹8-15 lakhs ($10K-$18K)',
      keySteps: [
        'Map all data flows and processing activities',
        'Identify and assess privacy risks to individuals',
        'Evaluate necessity and proportionality of processing',
        'Design risk mitigation measures',
        'Obtain DPO and legal team sign-off',
        'Document DPIA and keep updated'
      ],
      responsibleParty: 'Chief Privacy Officer / Legal Team',
      businessImpact: 'Demonstrates compliance, reduces liability, builds stakeholder trust'
    });

    recs.push({
      priority: 'CRITICAL',
      title: 'Implement Human-in-the-Loop (HITL) Oversight',
      rationale: 'EU AI Act and AIDA require meaningful human oversight for consequential decisions',
      timeline: '3-5 weeks',
      estimatedCost: '₹6-12 lakhs ($7K-$15K)',
      keySteps: [
        'Design AI-human handoff protocols',
        'Train human reviewers on AI system outputs',
        'Create escalation pathways for edge cases',
        'Implement override and audit logging',
        'Document oversight procedures'
      ],
      responsibleParty: 'Chief AI Officer / Operations Team',
      businessImpact: 'Reduces risk of errors, ensures accountability, meets regulatory requirements'
    });
  }

  // High priority
  if (matchingRegulations.some(r => r.category === 'ai_specific')) {
    recs.push({
      priority: 'HIGH',
      title: 'Develop AI Explainability Mechanisms',
      rationale: 'Transparency required under EU AI Act Article 13, GDPR Article 22, AIDA Section 12',
      timeline: '4-6 weeks',
      estimatedCost: '₹7-14 lakhs ($8K-$17K)',
      keySteps: [
        'Implement decision logging system',
        'Create user-facing explanation interface',
        'Document model logic and decision factors',
        'Test explanation quality with end-users',
        'Train customer service teams on explanations'
      ],
      responsibleParty: 'Chief Technology Officer / ML Engineering Team',
      businessImpact: 'Improves user trust, enables regulatory compliance, supports customer disputes'
    });
  }

  if (dataVolume === 'large' || dataVolume === 'very_large') {
    recs.push({
      priority: 'HIGH',
      title: 'Appoint Data Protection Officer (DPO)',
      rationale: 'Mandatory under GDPR Article 37 and DPDPA Section 30 for large-scale processing',
      timeline: '2-4 weeks',
      estimatedCost: '₹15-35 lakhs annually ($18K-$42K)',
      keySteps: [
        'Define DPO role, responsibilities, and reporting lines',
        'Recruit qualified candidate (CIPP/E or equivalent)',
        'Provide necessary resources and independence',
        'Register DPO with supervisory authorities',
        'Establish internal escalation protocols'
      ],
      responsibleParty: 'Chief Executive Officer / Board of Directors',
      businessImpact: 'Ensures internal compliance expertise, demonstrates regulatory commitment'
    });
  }

  // Medium priority
  recs.push({
    priority: 'MEDIUM',
    title: 'Conduct Comprehensive AI Bias and Fairness Audit',
    rationale: 'Prevent discrimination and ensure equitable outcomes across demographic groups',
    timeline: '6-8 weeks',
    estimatedCost: '₹10-20 lakhs ($12K-$24K)',
    keySteps: [
      'Collect demographic data (where legally permitted)',
      'Run fairness metrics (disparate impact, equalized odds)',
      'Identify protected groups with adverse outcomes',
      'Implement bias mitigation techniques',
      'Document audit methodology and findings',
      'Establish ongoing monitoring cadence'
    ],
    responsibleParty: 'Chief AI Officer / Ethics Committee',
    businessImpact: 'Reduces discrimination risk, protects brand reputation, aligns with ethical AI principles'
  });

  recs.push({
    priority: 'MEDIUM',
    title: 'Establish Comprehensive Documentation and Governance',
    rationale: 'Required for audits, demonstrating due diligence, and regulatory inspections',
    timeline: '3-4 weeks',
    estimatedCost: '₹4-9 lakhs ($5K-$11K)',
    keySteps: [
      'Document AI system architecture and design',
      'Record training data sources and characteristics',
      'Log all processing activities and data flows',
      'Maintain version control for models',
      'Create runbooks for incident response',
      'Establish periodic compliance reviews'
    ],
    responsibleParty: 'Chief Compliance Officer / Legal Team',
    businessImpact: 'Enables rapid audit response, demonstrates good-faith compliance efforts'
  });

  return recs;
}

app.listen(PORT, () => {
  console.log(`\n🎯 AetherMind C-Suite Edition - Backend Server`);
  console.log(`📍 Port: ${PORT}`);
  console.log(`✓ ${regulations.length} regulations loaded`);
  console.log(`✓ Status: RUNNING\n`);
});
