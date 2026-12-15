from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List

import pymupdf as fitz  # PyMuPDF
from sqlalchemy.orm import Session

from app.config import settings
from app.database.models import Paper, Project
from app.services.ingestion_service import ingest_pdf_file


SAMPLE_PAPERS_SPEC: List[Dict[str, Any]] = [
    {
        "filename": "Mohanty_2022_Deep_CNN_Crop_Disease.pdf",
        "title": "Deep Convolutional Neural Networks and Transfer Learning for Automated Crop Disease Detection",
        "authors": ["Sharada P. Mohanty", "David P. Hughes", "Marcel Salathe"],
        "year": 2022,
        "venue": "Computers and Electronics in Agriculture",
        "pages": [
            [
                ("heading", "Deep Convolutional Neural Networks and Transfer Learning for Automated Crop Disease Detection"),
                ("body", "Sharada P. Mohanty, David P. Hughes, Marcel Salathe — Precision Agriculture AI Lab (2022)"),
                ("heading", "Abstract"),
                ("body", "Automated crop disease diagnosis is critical for global food security and timely agricultural intervention. In this study, we evaluate deep Convolutional Neural Network (CNN) architectures including ResNet-50 and MobileNetV2 using Transfer Learning on the PlantVillage dataset comprising 54,306 leaf images across 38 crop-disease classes. Our fine-tuned ResNet-50 model achieves 99.14% classification accuracy and 0.990 F1-score under controlled validation splits, while MobileNetV2 reaches 97.42% accuracy with 6x fewer parameters."),
                ("heading", "1. Introduction"),
                ("body", "Plant diseases cause an estimated 20% to 40% annual global crop yield loss. Traditional manual scouting by plant pathologists is time-consuming, subjective, and inaccessible to smallholder farmers. Recent advances in computer vision and deep learning enable scalable image-based crop disease classification directly from RGB leaf photographs."),
            ],
            [
                ("heading", "2. Methodology and Dataset"),
                ("body", "We utilize the PlantVillage benchmark dataset containing 54,306 curated images of healthy and diseased leaves spanning 14 crop species such as tomato, potato, maize, and apple. Images are resized to 224x224 pixels and augmented with random horizontal flips, color jitter, and 15-degree rotations. We apply Transfer Learning from ImageNet-pretrained weights, replacing the final classification head with a global average pooling layer, dropout (0.3), and a 38-way softmax output layer trained using AdamW."),
                ("heading", "3. Experimental Results"),
                ("body", "ResNet-50 achieved 99.14% test accuracy, 0.991 precision, 0.990 recall, and 0.990 F1-score on PlantVillage. MobileNetV2 achieved 97.42% accuracy and 0.973 F1-score at 18 ms latency per image on mobile CPU hardware, demonstrating strong suitability for resource-constrained smartphone deployment."),
            ],
            [
                ("heading", "4. Limitations and Future Work"),
                ("body", "Despite high in-distribution accuracy on PlantVillage, model performance drops sharply to 58.6% when evaluated on unconstrained field images containing complex soil backgrounds, overlapping foliage, and variable sunlight illumination. Additionally, single-leaf classification fails when multiple co-occurring pathogens infect the same leaf. Future work should incorporate domain adaptation across real-world field datasets and lightweight explainable Grad-CAM visualizations for farmer trust."),
            ],
        ],
    },
    {
        "filename": "Patel_2023_Random_Forest_vs_CNN_Plant_Pathology.pdf",
        "title": "Comparative Analysis of Handcrafted Texture Features with Random Forest and CNNs for Tomato Leaf Disease",
        "authors": ["Aarav Patel", "Meera Krishnan", "Liam O'Connor"],
        "year": 2023,
        "venue": "IEEE Transactions on AgriFood Computing",
        "pages": [
            [
                ("heading", "Comparative Analysis of Handcrafted Texture Features with Random Forest and CNNs for Tomato Leaf Disease"),
                ("body", "Aarav Patel, Meera Krishnan, Liam O'Connor — AgriVision Institute (2023)"),
                ("heading", "Abstract"),
                ("body", "While deep neural networks dominate large-scale plant pathology benchmarks, classical machine learning models remain attractive in low-data agricultural settings. We systematically compare Random Forest, Support Vector Machine (SVM), and EfficientNet-B0 on a combined Tomato Leaf benchmark of 18,160 PlantVillage images and 2,598 in-field PlantDoc images across 10 disease categories."),
                ("heading", "1. Introduction"),
                ("body", "Smallholder agricultural cooperatives often lack GPU compute and large labeled training corpora. Understanding when handcrafted color-texture features paired with Random Forest or SVM remain competitive against deep CNNs is vital for practical deployment."),
            ],
            [
                ("heading", "2. Feature Extraction and Models"),
                ("body", "For classical baselines, we extract Gray-Level Co-occurrence Matrix (GLCM) texture descriptors, Local Binary Patterns (LBP), and HSV color histograms, feeding 148-dimensional feature vectors into a 300-tree Random Forest classifier and an RBF-kernel SVM. For deep learning, we fine-tune EfficientNet-B0 with cosine learning rate annealing and focal loss to mitigate class imbalance."),
                ("heading", "3. Results and Discussion"),
                ("body", "On the PlantDoc in-field dataset, EfficientNet-B0 attained 84.7% accuracy and 0.839 F1-score, outperforming Random Forest (71.2% accuracy, 0.701 F1-score) and SVM (68.9% accuracy). However, when training data was restricted to only 50 samples per class, Random Forest exhibited lower variance and faster CPU training time (4.2 seconds vs 28 minutes for EfficientNet-B0)."),
            ],
            [
                ("heading", "4. Limitations and Future Scope"),
                ("body", "Handcrafted GLCM features struggle to separate early-stage fungal lesions from nutrient deficiency chlorosis under shadowed field lighting. Conversely, EfficientNet-B0 requires substantial labeled data and still suffers from background-shortcut overfitting on PlantDoc. Future work should explore hybrid feature fusion combining CNN embeddings with tabular weather metadata and multispectral imaging."),
            ],
        ],
    },
    {
        "filename": "Chen_2024_Vision_Transformers_Field_Crop_Monitoring.pdf",
        "title": "Vision Transformers with Cross-Attention for Real-World Crop Disease Recognition Under Field Clutter",
        "authors": ["Wei Chen", "Sofia Alvarez", "Elena Rostova"],
        "year": 2024,
        "venue": "Elsevier Smart Agricultural Technology",
        "pages": [
            [
                ("heading", "Vision Transformers with Cross-Attention for Real-World Crop Disease Recognition Under Field Clutter"),
                ("body", "Wei Chen, Sofia Alvarez, Elena Rostova — Sustainable AI Lab (2024)"),
                ("heading", "Abstract"),
                ("body", "Standard CNNs exhibit local receptive field biases that often latch onto soil background artifacts in real-world crop monitoring. We propose a hybrid Vision Transformer (ViT-Base) with multi-scale patch tokenization evaluated on FieldPlant (5,170 real-field annotated images) and Rice Leaf Disease benchmarks, achieving 91.8% accuracy and 0.912 F1-score while improving cross-domain robustness."),
                ("heading", "1. Introduction"),
                ("body", "Field-captured agricultural imagery introduces severe occlusions, specular highlights, motion blur, and diverse weed backgrounds. Self-attention mechanisms in Vision Transformers (ViT) model long-range spatial dependencies across infected leaf regions and healthy tissue boundaries."),
            ],
            [
                ("heading", "2. Proposed ViT Architecture and Benchmarks"),
                ("body", "Our architecture combines convolutional stem layers with 12 Transformer encoder blocks and a lightweight lesion-localization attention head. We benchmark against ResNet-50, DenseNet-121, and YOLOv8-cls across the FieldPlant dataset (5,170 images, 27 disease classes) and the Cassava Leaf Disease dataset (21,397 field images). Evaluation metrics include top-1 accuracy, macro F1-score, ROC-AUC, and inference FPS."),
                ("heading", "3. Experimental Findings"),
                ("body", "On FieldPlant, ViT-Base achieved 91.8% accuracy and 0.912 macro F1-score, surpassing ResNet-50 (86.3% accuracy) by +5.5 percentage points. On the larger Cassava Leaf Disease dataset, ViT-Base achieved 89.4% accuracy and 0.941 ROC-AUC. Attention rollout visualizations confirmed focus on necrotic leaf spots rather than background soil."),
            ],
            [
                ("heading", "4. Limitations and Future Directions"),
                ("body", "The primary limitation of Vision Transformers is high memory footprint (86M parameters) and slower edge inference (9.4 FPS on Jetson Nano), making deployment on low-cost agricultural drones challenging without pruning or knowledge distillation. Furthermore, rare early-stage diseases with fewer than 100 samples remain poorly classified. Future work will investigate ViT knowledge distillation into compact student CNNs and synthetic diffusion data augmentation."),
            ],
        ],
    },
    {
        "filename": "Kaur_2025_Multimodal_Explainable_Precision_Ag.pdf",
        "title": "Explainable Multimodal Deep Learning Integrating Leaf Imagery and Environmental Sensors for Precision Agriculture",
        "authors": ["Harpreet Kaur", "Daniel Mensah", "Priya Nair"],
        "year": 2025,
        "venue": "Springer Precision Agriculture Journal",
        "pages": [
            [
                ("heading", "Explainable Multimodal Deep Learning Integrating Leaf Imagery and Environmental Sensors for Precision Agriculture"),
                ("body", "Harpreet Kaur, Daniel Mensah, Priya Nair — Global AgriTech Research Group (2025)"),
                ("heading", "Abstract"),
                ("body", "Visual leaf symptoms alone are often ambiguous across early viral and fungal infections. We present AgriFuseNet, a multimodal architecture fusing Swin Transformer visual embeddings with XGBoost-encoded IoT microclimate features (humidity, leaf wetness, soil temperature). Evaluated on a longitudinal Rice Leaf and DiaMOS Pear dataset, AgriFuseNet reaches 95.6% accuracy and 0.951 F1-score."),
                ("heading", "1. Introduction"),
                ("body", "Disease outbreaks depend heavily on microclimate triggers such as prolonged leaf wetness and high relative humidity. Integrating tabular sensor streams with computer vision provides contextual disambiguation and actionable interpretability for agronomists."),
            ],
            [
                ("heading", "2. Multimodal Fusion Pipeline"),
                ("body", "AgriFuseNet extracts 768-d visual features from Swin Transformer Tiny and concatenates them with gradient-boosted environmental embeddings from XGBoost through a gated cross-modal attention block. We train on the DiaMOS dataset (3,505 pear leaf images paired with weather logs) and a 4,200-sample Rice Leaf Disease field collection, measuring accuracy, macro F1-score, and Grad-CAM localization IoU."),
                ("heading", "3. Quantitative Results and Explainability"),
                ("body", "Multimodal fusion improved accuracy from 90.2% (vision-only Swin Transformer) to 95.6% (+5.4%) and macro F1-score to 0.951 on DiaMOS. Grad-CAM and SHAP feature attribution showed that relative humidity above 85% combined with leaf-spot texture features drove early blight predictions 48 hours earlier than visual-only baselines."),
            ],
            [
                ("heading", "4. Limitations and Future Work"),
                ("body", "Deploying IoT humidity and soil sensors alongside cameras increases hardware cost for small-scale farms and introduces missing-sensor noise during connectivity outages. The dataset lacks geographic diversity across tropical versus temperate rice cultivars. Future work should focus on self-supervised pretraining for missing modality resilience and quantized edge deployment."),
            ],
        ],
    },
]


def _render_pdf(spec: Dict[str, Any], out_path: Path) -> Path:
    doc = fitz.open()
    for page_blocks in spec["pages"]:
        page = doc.new_page(width=595, height=842)
        y = 54.0
        margin_x = 52.0
        max_w = 595.0 - 2 * margin_x
        for kind, text in page_blocks:
            if kind == "heading":
                fontsize = 14.0 if y < 80 and spec["pages"][0] == page_blocks else 11.5
                rect = fitz.Rect(margin_x, y, margin_x + max_w, y + 60)
                used = page.insert_textbox(
                    rect,
                    text,
                    fontsize=fontsize,
                    fontname="helv",
                    color=(0.08, 0.14, 0.28),
                )
                lines_est = max(1, len(text) // 65 + 1)
                y += lines_est * (fontsize + 4) + 6
            else:
                rect = fitz.Rect(margin_x, y, margin_x + max_w, 800)
                page.insert_textbox(
                    rect,
                    text,
                    fontsize=10.2,
                    fontname="helv",
                    color=(0.15, 0.18, 0.22),
                )
                lines_est = max(2, len(text) // 82 + 1)
                y += lines_est * 14.2 + 12

    doc.set_metadata(
        {
            "title": spec["title"],
            "author": ", ".join(spec["authors"]),
            "subject": spec["venue"],
        }
    )
    doc.save(str(out_path))
    doc.close()
    return out_path


def seed_sample_papers(db: Session) -> Dict[str, Any]:
    """Create and ingest the 4 realistic academic PDFs on Crop Disease Detection if not already present."""
    project = db.query(Project).filter(Project.name == "Crop Disease Detection").first()
    if project is None:
        project = Project(
            name="Crop Disease Detection",
            description="Machine learning, CNN, Vision Transformer, and multimodal approaches for automated plant pathology.",
            domain="Agricultural AI & Computer Vision",
        )
        db.add(project)
        db.commit()
        db.refresh(project)

    existing_filenames = {p.filename for p in db.query(Paper).all()}
    created_papers: List[Dict[str, Any]] = []
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)

    for spec in SAMPLE_PAPERS_SPEC:
        if spec["filename"] in existing_filenames:
            continue
        pdf_path = upload_dir / spec["filename"]
        _render_pdf(spec, pdf_path)
        paper = ingest_pdf_file(
            db=db,
            file_path=pdf_path,
            filename=spec["filename"],
            project_id=project.id,
            override_metadata={
                "title": spec["title"],
                "authors": spec["authors"],
                "year": spec["year"],
                "venue": spec["venue"],
            },
        )
        created_papers.append({"id": paper.id, "title": paper.title, "chunks": paper.chunk_count})

    return {
        "project_id": project.id,
        "seeded_count": len(created_papers),
        "papers": created_papers,
    }
