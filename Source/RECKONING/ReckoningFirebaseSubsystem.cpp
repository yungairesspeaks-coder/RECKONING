#include "ReckoningFirebaseSubsystem.h"

#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "Json.h"
#include "JsonUtilities.h"
#include "Misc/ConfigCacheIni.h"
#include "GenericPlatform/GenericPlatformHttp.h"

void UReckoningFirebaseSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);
    GConfig->GetString(TEXT("Reckoning.Firebase"), TEXT("ApiKey"), ApiKey, GGameIni);
    GConfig->GetString(TEXT("Reckoning.Firebase"), TEXT("ProjectId"), ProjectId, GGameIni);
}

void UReckoningFirebaseSubsystem::CreateAccount(const FString& Email, const FString& Password, FReckoningFirebaseCallback Callback)
{
    Authenticate(TEXT("signUp"), Email, Password, MoveTemp(Callback));
}

void UReckoningFirebaseSubsystem::SignIn(const FString& Email, const FString& Password, FReckoningFirebaseCallback Callback)
{
    Authenticate(TEXT("signInWithPassword"), Email, Password, MoveTemp(Callback));
}

void UReckoningFirebaseSubsystem::Authenticate(const FString& Endpoint, const FString& Email, const FString& Password, FReckoningFirebaseCallback Callback)
{
    if (ApiKey.IsEmpty())
    {
        Callback.ExecuteIfBound(false, TEXT("Firebase ApiKey is missing. Set it in Config/DefaultGame.ini or your build configuration."));
        return;
    }

    TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
    Body->SetStringField(TEXT("email"), Email);
    Body->SetStringField(TEXT("password"), Password);
    Body->SetBoolField(TEXT("returnSecureToken"), true);
    FString BodyText;
    TSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&BodyText);
    FJsonSerializer::Serialize(Body, Writer);

    const FString Url = FString::Printf(TEXT("https://identitytoolkit.googleapis.com/v1/accounts:%s?key=%s"), *Endpoint, *FGenericPlatformHttp::UrlEncode(ApiKey));
    TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
    Request->SetURL(Url);
    Request->SetVerb(TEXT("POST"));
    Request->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
    Request->SetContentAsString(BodyText);
    Request->OnProcessRequestComplete().BindLambda([this, Callback](FHttpRequestPtr Req, FHttpResponsePtr Response, bool bConnected) mutable
    {
        if (!bConnected || !Response.IsValid())
        {
            Callback.ExecuteIfBound(false, TEXT("Firebase Authentication request failed to connect."));
            return;
        }
        TSharedPtr<FJsonObject> Json;
        const TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(Response->GetContentAsString());
        if (!FJsonSerializer::Deserialize(Reader, Json) || !Json.IsValid())
        {
            Callback.ExecuteIfBound(false, TEXT("Firebase returned an unreadable authentication response."));
            return;
        }
        if (Response->GetResponseCode() < 200 || Response->GetResponseCode() >= 300)
        {
            FString ErrorMessage = TEXT("Firebase Authentication rejected the request.");
            const TSharedPtr<FJsonObject>* ErrorObject = nullptr;
            if (Json->TryGetObjectField(TEXT("error"), ErrorObject) && ErrorObject && ErrorObject->IsValid())
                (*ErrorObject)->TryGetStringField(TEXT("message"), ErrorMessage);
            Callback.ExecuteIfBound(false, ErrorMessage);
            return;
        }
        Json->TryGetStringField(TEXT("idToken"), IdToken);
        Json->TryGetStringField(TEXT("localId"), UserId);
        Callback.ExecuteIfBound(IsAuthenticated(), IsAuthenticated() ? TEXT("Firebase player account authenticated.") : TEXT("Firebase response did not include a player token."));
    });
    Request->ProcessRequest();
}

void UReckoningFirebaseSubsystem::SignOut()
{
    IdToken.Reset();
    UserId.Reset();
}

bool UReckoningFirebaseSubsystem::IsValidSlot(const FString& Slot) const
{
    return Slot == TEXT("campaign") || Slot == TEXT("settings");
}

void UReckoningFirebaseSubsystem::SaveJsonSlot(const FString& Slot, const FString& JsonPayload, FReckoningFirebaseCallback Callback)
{
    if (!IsAuthenticated() || ProjectId.IsEmpty())
    {
        Callback.ExecuteIfBound(false, TEXT("Sign in and configure Firebase ProjectId before saving."));
        return;
    }
    if (!IsValidSlot(Slot))
    {
        Callback.ExecuteIfBound(false, TEXT("Invalid save slot. Allowed slots: campaign, settings."));
        return;
    }

    TSharedPtr<FJsonObject> ParsedPayload;
    const TSharedRef<TJsonReader<>> PayloadReader = TJsonReaderFactory<>::Create(JsonPayload);
    if (!FJsonSerializer::Deserialize(PayloadReader, ParsedPayload) || !ParsedPayload.IsValid())
    {
        Callback.ExecuteIfBound(false, TEXT("Save payload must be a valid JSON object."));
        return;
    }

    TSharedRef<FJsonObject> Fields = MakeShared<FJsonObject>();
    TSharedRef<FJsonObject> PayloadField = MakeShared<FJsonObject>();
    PayloadField->SetStringField(TEXT("stringValue"), JsonPayload);
    Fields->SetObjectField(TEXT("payloadJson"), PayloadField);

    TSharedRef<FJsonObject> VersionField = MakeShared<FJsonObject>();
    VersionField->SetStringField(TEXT("integerValue"), TEXT("1"));
    Fields->SetObjectField(TEXT("schemaVersion"), VersionField);

    TSharedRef<FJsonObject> TimeField = MakeShared<FJsonObject>();
    TimeField->SetStringField(TEXT("timestampValue"), FDateTime::UtcNow().ToIso8601());
    Fields->SetObjectField(TEXT("updatedAt"), TimeField);

    TSharedRef<FJsonObject> Root = MakeShared<FJsonObject>();
    Root->SetObjectField(TEXT("fields"), Fields);
    FString BodyText;
    TSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&BodyText);
    FJsonSerializer::Serialize(Root, Writer);

    const FString Url = FString::Printf(TEXT("https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/users/%s/saves/%s"), *ProjectId, *UserId, *Slot);
    TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
    Request->SetURL(Url);
    Request->SetVerb(TEXT("PATCH"));
    Request->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
    Request->SetHeader(TEXT("Authorization"), FString::Printf(TEXT("Bearer %s"), *IdToken));
    Request->SetContentAsString(BodyText);
    Request->OnProcessRequestComplete().BindLambda([Callback](FHttpRequestPtr Req, FHttpResponsePtr Response, bool bConnected) mutable
    {
        const bool bOk = bConnected && Response.IsValid() && Response->GetResponseCode() >= 200 && Response->GetResponseCode() < 300;
        Callback.ExecuteIfBound(bOk, bOk ? TEXT("Cloud save uploaded to Firestore.") : TEXT("Firestore save failed. Check Authentication, project configuration and Firestore rules."));
    });
    Request->ProcessRequest();
}

void UReckoningFirebaseSubsystem::LoadJsonSlot(const FString& Slot, FReckoningFirebaseCallback Callback)
{
    if (!IsAuthenticated() || ProjectId.IsEmpty())
    {
        Callback.ExecuteIfBound(false, TEXT("Sign in and configure Firebase ProjectId before loading."));
        return;
    }
    if (!IsValidSlot(Slot))
    {
        Callback.ExecuteIfBound(false, TEXT("Invalid save slot. Allowed slots: campaign, settings."));
        return;
    }

    const FString Url = FString::Printf(TEXT("https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/users/%s/saves/%s"), *ProjectId, *UserId, *Slot);
    TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
    Request->SetURL(Url);
    Request->SetVerb(TEXT("GET"));
    Request->SetHeader(TEXT("Authorization"), FString::Printf(TEXT("Bearer %s"), *IdToken));
    Request->OnProcessRequestComplete().BindLambda([Callback](FHttpRequestPtr Req, FHttpResponsePtr Response, bool bConnected) mutable
    {
        if (!bConnected || !Response.IsValid() || Response->GetResponseCode() < 200 || Response->GetResponseCode() >= 300)
        {
            Callback.ExecuteIfBound(false, TEXT("Firestore load failed or this save slot does not exist."));
            return;
        }
        TSharedPtr<FJsonObject> Root;
        const TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(Response->GetContentAsString());
        if (!FJsonSerializer::Deserialize(Reader, Root) || !Root.IsValid())
        {
            Callback.ExecuteIfBound(false, TEXT("Firestore returned an unreadable save document."));
            return;
        }
        const TSharedPtr<FJsonObject>* Fields = nullptr;
        const TSharedPtr<FJsonObject>* PayloadField = nullptr;
        FString Payload;
        if (Root->TryGetObjectField(TEXT("fields"), Fields) && Fields && (*Fields)->TryGetObjectField(TEXT("payloadJson"), PayloadField) && PayloadField)
            (*PayloadField)->TryGetStringField(TEXT("stringValue"), Payload);
        if (Payload.IsEmpty())
        {
            Callback.ExecuteIfBound(false, TEXT("Save document is missing payloadJson. Portal saves are also supported when payloadJson is present."));
            return;
        }
        Callback.ExecuteIfBound(true, Payload);
    });
    Request->ProcessRequest();
}
