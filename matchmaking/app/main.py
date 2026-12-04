from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel, field_validator
from typing import List, Optional, Dict, Any, Union
import numpy as np

app = FastAPI(
    title="S-Match Matchmaking Engine API",
    description="Microservice for multi-factor player matching (Module M4)",
    version="1.1.0"
)

class Point(BaseModel):
    latitude: float = 16.0544
    longitude: float = 108.2022

class UserProfile(BaseModel):
    user_id: str
    skill: Optional[Union[List[float], Dict[str, Any]]] = None
    skills: Optional[List[float]] = None
    available_time_slots: List[str] = []
    available_hours: Optional[List[int]] = []
    location: Optional[Point] = None
    lat: Optional[float] = None
    lon: Optional[float] = None
    max_distance_km: Optional[float] = 20.0
    playing_style: List[str] = []
    reliability_score: float = 5.0

    @field_validator('skills', mode='before')
    def parse_skills(cls, v, info):
        raw_skill = v if v is not None else info.data.get('skill')
        
        if isinstance(raw_skill, dict):
            return [
                float(raw_skill.get('smash', 3.0)),
                float(raw_skill.get('defense', 3.0)),
                float(raw_skill.get('net_play', 3.0)),
                float(raw_skill.get('stamina', 3.0)),
                float(raw_skill.get('footwork', 3.0)),
                float(raw_skill.get('serve', 3.0))
            ]
        elif isinstance(raw_skill, list):
            return [float(x) for x in raw_skill]
        return v

class MatchRequestPayload(BaseModel):
    current_user: Optional[UserProfile] = None
    host: Optional[UserProfile] = None
    candidates: List[UserProfile] = []
    limit: Optional[int] = 5

class DistanceRequestPayload(BaseModel):
    point_a: Optional[Point] = None
    point_b: Optional[Point] = None
    lat1: Optional[float] = None
    lon1: Optional[float] = None
    lat2: Optional[float] = None
    lon2: Optional[float] = None

def calculate_haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    dlat = np.radians(lat2 - lat1)
    dlon = np.radians(lon2 - lon1)
    a = np.sin(dlat / 2)**2 + np.cos(np.radians(lat1)) * np.cos(np.radians(lat2)) * np.sin(dlon / 2)**2
    c = 2 * np.arcsin(np.sqrt(a))
    return float(R * c)

@app.post("/api/v1/distance")
@app.post("/distance")
def api_calculate_distance(payload: DistanceRequestPayload):
    lat1 = payload.lat1 if payload.lat1 is not None else (payload.point_a.latitude if payload.point_a else 16.0544)
    lon1 = payload.lon1 if payload.lon1 is not None else (payload.point_a.longitude if payload.point_a else 108.2022)
    lat2 = payload.lat2 if payload.lat2 is not None else (payload.point_b.latitude if payload.point_b else 16.0544)
    lon2 = payload.lon2 if payload.lon2 is not None else (payload.point_b.longitude if payload.point_b else 108.2022)

    dist = calculate_haversine(lat1, lon1, lat2, lon2)
    return {
        "distance_km": round(dist, 2),
        "unit": "km"
    }

REQUIRED_SKILL_KEYS = ("smash", "defense", "net_play", "stamina", "footwork", "serve")

def extract_skill_vector(
    skills: Optional[List[float]],
    skill: Optional[Union[List[float], Dict[str, Any]]],
    strict: bool,
) -> Optional[List[float]]:
    if isinstance(skills, list):
        return [float(x) for x in skills]
    if isinstance(skill, list):
        return [float(x) for x in skill]
    if isinstance(skill, dict):
        if strict and any(k not in skill or skill[k] is None for k in REQUIRED_SKILL_KEYS):
            return None
        return [float(skill.get(k, 3.0)) for k in REQUIRED_SKILL_KEYS]
    return None

def compute_time_overlap(u_hours: List[int], c_hours: List[int], u_slots: List[str], c_slots: List[str]) -> float:
    if u_hours and c_hours:
        set_u, set_c = set(u_hours), set(c_hours)
        intersection = set_u.intersection(set_c)
        union = set_u.union(set_c)
        return float(len(intersection) / len(union)) if union else 1.0
    if u_slots and c_slots:
        set_u, set_c = set(u_slots), set(c_slots)
        intersection = set_u.intersection(set_c)
        union = set_u.union(set_c)
        return float(len(intersection) / len(union)) if union else 1.0
    return 1.0

def compute_style_similarity(u_style: List[str], c_style: List[str]) -> float:
    if not u_style or not c_style:
        return 0.8
    set_u, set_c = set(u_style), set(c_style)
    return 1.0 if set_u.intersection(set_c) else 0.5

@app.post("/api/v1/match")
@app.post("/match")
def finalize_matchmaking(payload: MatchRequestPayload):
    user = payload.current_user if payload.current_user is not None else payload.host
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Error: Host skill profile is incomplete. Exactly 6 performance metrics are required."
        )

    skills_list = extract_skill_vector(user.skills, user.skill, strict=True)

    if not skills_list or len(skills_list) != 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Error: Host skill profile is incomplete. Exactly 6 performance metrics are required."
        )

    candidates = payload.candidates
    if not candidates:
        if payload.current_user is not None:
            return {
                "total_candidates_processed": 0,
                "matched_users": []
            }
        return []

    matched_users = []
    
    u_lat = user.location.latitude if user.location else (user.lat if user.lat is not None else 16.0544)
    u_lon = user.location.longitude if user.location else (user.lon if user.lon is not None else 108.2022)
    max_allowed_dist = user.max_distance_km if user.max_distance_km is not None else 20.0
    user_skills_arr = np.array(skills_list)

    for cand in candidates:
        c_lat = cand.location.latitude if cand.location else (cand.lat if cand.lat is not None else 16.0544)
        c_lon = cand.location.longitude if cand.location else (cand.lon if cand.lon is not None else 108.2022)

        dist = calculate_haversine(u_lat, u_lon, c_lat, c_lon)
        
        cand_max_dist = cand.max_distance_km if cand.max_distance_km is not None else 20.0
        if dist > max_allowed_dist or dist > cand_max_dist:
            continue

        cand_skills = extract_skill_vector(cand.skills, cand.skill, strict=False)
        # Enforce the requested numeric range before similarity scoring. Never
        # round a candidate into eligibility or treat an unassessed vector as 5.
        preferred = user.skill if isinstance(user.skill, dict) else {}
        minimum = preferred.get("preferred_min", 1)
        maximum = preferred.get("preferred_max", 5)
        assessed = (cand_skills is not None and len(cand_skills) == 6
                    and all(np.isfinite(v) and 1 <= v <= 5 for v in cand_skills))
        if (minimum != 1 or maximum != 5) and (
            not assessed or not minimum <= sum(cand_skills) / 6 <= maximum
        ):
            continue
        if not cand_skills or len(cand_skills) != 6:
            cand_skills = [3.0] * 6

        cand_skills_arr = np.array(cand_skills)

        # 1. Skill Score (30%)
        skill_similarity = max(0.0, 1.0 - (np.linalg.norm(user_skills_arr - cand_skills_arr) / 10.0))
        skill_score = skill_similarity * 100.0

        # 2. Distance Score (25%)
        if max_allowed_dist > 0:
            distance_score = max(0.0, 1.0 - (dist / max_allowed_dist)) * 100.0
        else:
            distance_score = 100.0 if dist == 0 else 0.0

        # 3. Time Score (20%)
        time_overlap = compute_time_overlap(
            user.available_hours or [], cand.available_hours or [],
            user.available_time_slots or [], cand.available_time_slots or []
        )
        time_score = time_overlap * 100.0

        # 4. Reliability Score (15%)
        rel_score = min(100.0, max(0.0, (cand.reliability_score / 5.0) * 100.0))

        # 5. Style Score (10%)
        style_sim = compute_style_similarity(user.playing_style, cand.playing_style)
        style_score = style_sim * 100.0

        # Tính tổng điểm 5 yếu tố chuẩn (không còn hằng số +0.45)
        total_score = (
            (skill_score * 0.30) +
            (distance_score * 0.25) +
            (time_score * 0.20) +
            (rel_score * 0.15) +
            (style_score * 0.10)
        )

        matched_users.append({
            "user_id": cand.user_id,
            "match_score": round(total_score, 2),
            "distance_km": round(dist, 2),
            "breakdown": {
                "skill_score": round(skill_score, 2),
                "distance_score": round(distance_score, 2),
                "time_score": round(time_score, 2),
                "reliability_score": round(rel_score, 2),
                "style_score": round(style_score, 2)
            }
        })

    matched_users.sort(key=lambda x: (-x["match_score"], x["distance_km"]))
    
    if payload.limit is not None:
        matched_users = matched_users[:payload.limit]

    if payload.current_user is not None:
        return {
            "total_candidates_processed": len(candidates),
            "matched_users": matched_users
        }
    else:
        return matched_users
